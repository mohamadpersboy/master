import { afterEach, describe, expect, test, vi } from "vitest";

import { proxy } from "@/proxy";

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
