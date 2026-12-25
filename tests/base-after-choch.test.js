import { beforeEach, describe, expect, it, vi } from "vitest";

import MinuteCandle from "@/models/minute-candle.model";
import MinuteChoch from "@/models/minute-choch.model";
import TempMinuteChoch from "@/models/temp-minute-choch.model";
import { detectChoChs } from "@/services/chochs/minute-choch.service";

const fakeModel = vi.hoisted(() => async () => {
  const { createFakeModel } = await import("./helpers/fake-model");
  return { default: createFakeModel() };
});

vi.mock("@/models/five-second-candle.model", fakeModel);
vi.mock("@/models/minute-candle.model", fakeModel);
vi.mock("@/models/minute-choch.model", fakeModel);
vi.mock("@/models/temp-minute-choch.model", fakeModel);

const MIRROR = 200;

// [high, low] after a bullish CHOCH; the opposite case is its mirror image.
const ROWS = [
  [100, 95],
  [110, 99], // completed the last CHOCH
  [108, 101], // lower high than the CHOCH candle
  [107, 100], // lower high again
];

function candle(type, index) {
  const [high, low] = ROWS[index];
  const [h, l] =
    type === "bullish" ? [high, low] : [MIRROR - low, MIRROR - high];
  return { index, time: index * 60, open: l, high: h, low: l, close: h };
}

describe.each([
  ["bullish", "bearish", "bullishCh"],
  ["bearish", "bullish", "bearishCh"],
])("Base after a %s CHOCH", (last, next, ch) => {
  beforeEach(() => {
    const closing = candle(last, 1);
    MinuteChoch.docs = [{ index: 1, type: last, [ch]: closing }];
    TempMinuteChoch.docs = [
      ["primary", next],
      ["secondary", ""],
    ].map(([name, type]) => {
      const doc = {
        name,
        type,
        base: null,
        break: null,
        min: null,
        max: null,
        bullishCh: null,
        bearishCh: null,
        save: async () => doc,
      };
      return doc;
    });
  });

  it("is never the candle that completed it", async () => {
    MinuteCandle.docs = [0, 1, 2].map((index) => candle(last, index));

    await detectChoChs(1);

    expect(TempMinuteChoch.docs[0].base).toBeNull();
  });

  it("can be the candle right after it", async () => {
    MinuteCandle.docs = [0, 1, 2, 3].map((index) => candle(last, index));

    await detectChoChs(1);

    expect(TempMinuteChoch.docs[0].base.index).toBe(2);
  });
});
