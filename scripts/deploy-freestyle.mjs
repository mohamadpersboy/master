import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";

import { Freestyle } from "freestyle";

import { deploy, readAppEnv } from "./freestyle.mjs";

const { FREESTYLE_API_KEY, FREESTYLE_DOMAIN, GITHUB_STEP_SUMMARY } = process.env;

if (!FREESTYLE_API_KEY) {
  throw new Error("Missing in the GitHub environment: FREESTYLE_API_KEY");
}

const appEnv = readAppEnv(process.env);
const release = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
const archive = execFileSync("git", ["archive", "--format=tar.gz", "HEAD"], {
  maxBuffer: 64 * 1024 * 1024,
});

const result = await deploy({
  freestyle: new Freestyle({ apiKey: FREESTYLE_API_KEY }),
  release,
  archive,
  appEnv,
  domain: FREESTYLE_DOMAIN,
  log: console.log,
});

const summary = [
  `Address: https://${FREESTYLE_DOMAIN}`,
  `MongoDB: ${result.database ? "connected" : "NOT connected"}`,
  `Faraz: ${result.faraz ? "reachable" : "NOT reachable"}`,
  `Server's outgoing IP (for the MongoDB Atlas access list): ${result.egressIpv4 ?? "unknown"}`,
];

console.log(summary.join("\n"));
if (GITHUB_STEP_SUMMARY) {
  appendFileSync(GITHUB_STEP_SUMMARY, summary.map((line) => `- ${line}\n`).join(""));
}

if (!result.database || !result.faraz) {
  console.error("::error::The app is running, but a connection failed. See the summary.");
  process.exitCode = 1;
}
