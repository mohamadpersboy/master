import axios from "axios";
import { expect, it, vi } from "vitest";

import fetchCandles from "@/services/candles/fetch-candles";

vi.mock("axios", () => ({ default: { get: vi.fn() } }));
vi.mock("@/lib/faraz", () => ({
  default: {
    url: "https://faraz.test",
    symbol: "TEST",
    headers: { Cookie: "farazSession=secret" },
  },
}));

it("reports why Faraz refused, without the session cookies", async () => {
  axios.get.mockImplementation((_url, config) =>
    Promise.reject(
      Object.assign(new Error("Request failed with status code 400"), {
        config,
        response: { data: { message: "The user has no credit!" } },
      })
    )
  );

  const error = await fetchCandles({ resolution: "1", countback: 1 }).catch(
    (failure) => failure
  );

  expect(error.message).toBe("Faraz: The user has no credit!");
  expect(JSON.stringify(error, Object.getOwnPropertyNames(error))).not.toContain("secret");
  expect(error.cause).toBeUndefined();
});
