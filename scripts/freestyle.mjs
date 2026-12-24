// Values the app needs on the server. They come from the GitHub environment.
export const APP_ENV_NAMES = [
  "APP_PASSWORD",
  "MONGODB_URI",
  "FARAZ_URL",
  "FARAZ_SYMBOL",
  "FARAZ_SESSION",
  "FARAZ_X_ACCESS_TOKEN",
  "FARAZ_LOGIN_STORE",
];

export const VM_SLUG = "master";
export const APP_PORT = 3000;

const APP_ROOT = "/srv/master";
const SERVICE = "master";

// Smallest Ubuntu image: 2 vCPU and 4 GiB. The Free plan's monthly allowance
// (200 vCPU-hours, 400 GiB-hours) keeps this size awake for 100 hours.
const SNAPSHOT = "freestyle/ubuntu-sm";

// The server sleeps when nobody calls it and wakes on the next request.
// maxRunSeconds also pauses it when background traffic, such as the MongoDB
// driver's heartbeat, keeps it from ever counting as idle.
const RUNNING_LIMITS = { idleTimeoutSeconds: 120, maxRunSeconds: 1800 };
const DEPLOY_LIMITS = { idleTimeoutSeconds: 900, maxRunSeconds: 3600 };

const OUTBOUND_ONLY = {
  rules: [{ action: "allow", source: {}, destination: { public: true } }],
};

export function readAppEnv(source) {
  const values = {};
  const missing = [];

  for (const name of APP_ENV_NAMES) {
    const value = (source[name] ?? "").trim();

    if (!value) missing.push(name);
    else if (/[\r\n]/.test(value)) throw new Error(`${name} must be a single line.`);
    else values[name] = value;
  }

  if (missing.length > 0) {
    throw new Error(`Missing in the GitHub environment: ${missing.join(", ")}`);
  }

  return values;
}

/** Format values for systemd's EnvironmentFile, which unescapes \ " ` and $. */
export function toEnvironmentFile(values) {
  return Object.entries(values)
    .map(([name, value]) => `${name}="${value.replace(/[\\"`$]/g, "\\$&")}"\n`)
    .join("");
}

/** Create or reuse the VM, install this commit on it, and publish the domain. */
export async function deploy({ freestyle, release, archive, appEnv, domain, log }) {
  const vm = await prepareVm(freestyle, log);

  try {
    await installRelease(vm, { release, archive, log });
    await startService(vm, { release, appEnv, log });
  } finally {
    await vm.update(RUNNING_LIMITS);
  }

  await publishDomain(freestyle, vm, domain);
  const { egressIpv4 } = await vm.data();

  return { ...(await checkConnections(vm)), egressIpv4 };
}

async function prepareVm(freestyle, log) {
  let data;

  try {
    data = await freestyle.vms.get(VM_SLUG);
  } catch (error) {
    if (error.status !== 404) throw error;
  }

  if (!data) {
    log("Creating the server");
    const { vm } = await freestyle.vms.create({
      slug: VM_SLUG,
      snapshotId: SNAPSHOT,
      firewall: OUTBOUND_ONLY,
      ...DEPLOY_LIMITS,
    });
    return vm;
  }

  const vm = freestyle.vms.ref(data.id);
  await vm.update(DEPLOY_LIMITS);

  if (data.state !== "running") {
    log(`Waking the server (it was ${data.state})`);
    await vm.start();
  }

  return vm;
}

async function installRelease(vm, { release, archive, log }) {
  const directory = `${APP_ROOT}/releases/${release}`;
  const built = await vm.exec({
    command: `test -f ${directory}/.next/BUILD_ID`,
    linuxUser: "root",
  });

  if (built.statusCode === 0) {
    log("This version is already built on the server");
    return;
  }

  log("Uploading the code");
  await run(vm, `rm -rf ${directory} && mkdir -p ${directory}`);
  await vm.fs.writeFile(`/tmp/${release}.tar.gz`, archive);
  await run(vm, `tar -xzf /tmp/${release}.tar.gz -C ${directory} && rm /tmp/${release}.tar.gz`);

  log("Installing packages");
  await run(vm, `cd ${directory} && npm install --no-audit --no-fund`);

  log("Building the app");
  // The build only needs MONGODB_URI to be set. It does not connect.
  await run(vm, `cd ${directory} && npm run build`, {
    MONGODB_URI: "mongodb://127.0.0.1:27017/build",
  });
}

async function startService(vm, { release, appEnv, log }) {
  const directory = `${APP_ROOT}/releases/${release}`;
  const node = (await run(vm, "command -v node")).trim();

  log("Starting the app");
  await vm.fs.writeTextFile(`/tmp/${SERVICE}.env`, toEnvironmentFile(appEnv), { mode: 0o600 });
  await vm.fs.writeTextFile(
    `/tmp/${SERVICE}.service`,
    `[Unit]
After=network-online.target
Wants=network-online.target

[Service]
WorkingDirectory=${APP_ROOT}/current
EnvironmentFile=/etc/${SERVICE}.env
Environment=NODE_ENV=production
ExecStart=${node} node_modules/next/dist/bin/next start -p ${APP_PORT}
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
`
  );
  await run(
    vm,
    [
      "set -e",
      `install -o root -g root -m 600 /tmp/${SERVICE}.env /etc/${SERVICE}.env`,
      `install -o root -g root -m 644 /tmp/${SERVICE}.service /etc/systemd/system/${SERVICE}.service`,
      `rm /tmp/${SERVICE}.env /tmp/${SERVICE}.service`,
      `ln -sfn ${directory} ${APP_ROOT}/current`,
      "systemctl daemon-reload",
      `systemctl enable ${SERVICE}`,
      `systemctl restart ${SERVICE}`,
    ].join("\n")
  );

  // 401 is the app asking for its password, so the app is up.
  await run(
    vm,
    `for i in $(seq 1 30); do
  code=$(curl -s -o /dev/null -m 5 -w '%{http_code}' http://127.0.0.1:${APP_PORT}/ || true)
  [ "$code" = 401 ] && exit 0
  sleep 1
done
journalctl -u ${SERVICE} -n 30 --no-pager >&2
exit 1`
  );

  await run(
    vm,
    `find ${APP_ROOT}/releases -mindepth 1 -maxdepth 1 ! -name ${release} -exec rm -rf {} +`
  );
}

async function publishDomain(freestyle, vm, domain) {
  const { rules } = await freestyle.tls.rules.list({ vmId: vm.id });

  if (rules.some((rule) => rule.domain === domain)) return;

  await freestyle.tls.rules.create({
    action: "allow",
    domain,
    source: { public: true },
    destination: { vmId: vm.id, port: APP_PORT },
  });
}

/** Ask the server itself whether it can reach MongoDB and Faraz. */
async function checkConnections(vm) {
  const load = `set -a; . /etc/${SERVICE}.env; set +a;`;
  const database = await vm.exec({
    command: `${load} curl -sf -o /dev/null -m 60 -u "app:$APP_PASSWORD" 'http://127.0.0.1:${APP_PORT}/api/chochs/minute?limit=1'`,
    linuxUser: "root",
    timeoutMs: 90_000,
  });
  // Any HTTP answer means Faraz is reachable. This does not test the session.
  const faraz = await vm.exec({
    command: `${load} curl -s -o /dev/null -m 20 "$FARAZ_URL"`,
    linuxUser: "root",
    timeoutMs: 30_000,
  });

  return { database: database.statusCode === 0, faraz: faraz.statusCode === 0 };
}

async function run(vm, command, env) {
  const result = await vm.exec({ command, env, linuxUser: "root", timeoutMs: 300_000 });

  if (result.statusCode !== 0) {
    const output = `${result.stdout ?? ""}\n${result.stderr ?? ""}`.trim().slice(-3000);
    throw new Error(`Server command failed (${result.statusCode ?? "timed out"}):\n${output}`);
  }

  return result.stdout ?? "";
}
