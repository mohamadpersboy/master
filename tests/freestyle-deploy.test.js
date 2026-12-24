import { afterEach, describe, expect, test, vi } from "vitest";

import { proxy } from "@/proxy";
import { APP_ENV_NAMES, readAppEnv, toEnvironmentFile } from "@/scripts/freestyle.mjs";

const complete = Object.fromEntries(APP_ENV_NAMES.map((name) => [name, "value"]));

describe("server environment", () => {
  test("names every missing value", () => {
    expect(() => readAppEnv({ ...complete, MONGODB_URI: " ", FARAZ_URL: undefined })).toThrow(
      "MONGODB_URI, FARAZ_URL"
    );
  });

  test("trims pasted values and rejects line breaks inside them", () => {
    expect(readAppEnv({ ...complete, FARAZ_SYMBOL: "XAUUSD\n" }).FARAZ_SYMBOL).toBe("XAUUSD");
    expect(() => readAppEnv({ ...complete, FARAZ_SESSION: "a\nb" })).toThrow("FARAZ_SESSION");
  });

  test("escapes characters that systemd would read as syntax", () => {
    expect(toEnvironmentFile({ A: 'p$1"\\`#%' })).toBe('A="p\\$1\\"\\\\\\`#%"\n');
  });
});

describe("password check", () => {
  afterEach(() => vi.unstubAllEnvs());

  const status = (authorization) =>
    proxy(new Request("https://app.test/", { headers: authorization ? { authorization } : {} }))
      .status;
  const basic = (text) => `Basic ${Buffer.from(text).toString("base64")}`;

  test("asks for the password and accepts any username", () => {
    vi.stubEnv("APP_PASSWORD", "a:b");
    expect(status()).toBe(401);
    expect(status(basic("me:wrong"))).toBe(401);
    expect(status(basic("me:a:b"))).toBe(200);
  });

  test("is off when no password is set", () => {
    vi.stubEnv("APP_PASSWORD", "");
    expect(status()).toBe(200);
  });
});
