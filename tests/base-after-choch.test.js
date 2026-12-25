import { beforeEach, describe, expect, it, vi } from "vitest";

import MinuteCandle from "@/models/minute-candle.model";
import MinuteChoch from "@/models/minute-choch.model";
import TempMinuteChoch from "@/models/temp-minute-choch.model";
import { detectChoChs } from "@/services/chochs/choch-detector";
import { MINUTE } from "@/services/chochs/choch-timeframes";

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

function setState(primaryType, primary = {}) {
  TempMinuteChoch.docs = ["primary", "secondary"].map((name) => {
    const doc = {
      name,
      type: name === "primary" ? primaryType : "",
      base: null,
      break: null,
      min: null,
      max: null,
      bullishCh: null,
      bearishCh: null,
      ...(name === "primary" && primary),
      save: async () => doc,
    };
    return doc;
  });
}

describe.each([
  ["bullish", "bearish", "bullishCh"],
  ["bearish", "bullish", "bearishCh"],
])("Base after a %s CHOCH", (last, next, ch) => {
  beforeEach(() => {
    const closing = candle(last, 1);
    MinuteChoch.docs = [{ index: 1, type: last, [ch]: closing }];
    setState(next);
  });

  it("is never the candle that completed it", async () => {
    MinuteCandle.docs = [0, 1, 2].map((index) => candle(last, index));

    await detectChoChs(MINUTE, 1);

    expect(TempMinuteChoch.docs[0].base).toBeNull();
  });

  it("can be the candle right after it", async () => {
    MinuteCandle.docs = [0, 1, 2, 3].map((index) => candle(last, index));

    await detectChoChs(MINUTE, 1);

    expect(TempMinuteChoch.docs[0].base.index).toBe(2);
  });
});

describe.each([
  ["bearish", "min"],
  ["bullish", "max"],
])("Secondary Base in a %s structure", (type, extreme) => {
  // Seen from a bearish structure, ROWS[1] is its Break.
  const mirrored = type === "bearish" ? "bullish" : "bearish";
  // Out of reach, so no CHOCH is found.
  const farAway = { index: 0, time: 0, high: 1000, low: -1000 };

  beforeEach(() => {
    MinuteChoch.docs = [];
    setState(type, {
      base: candle(mirrored, 0),
      break: candle(mirrored, 1),
      [extreme]: farAway,
    });
  });

  it("is never the primary Break", async () => {
    MinuteCandle.docs = [0, 1, 2].map((index) => candle(mirrored, index));

    await detectChoChs(MINUTE, 1);

    expect(TempMinuteChoch.docs[1].base).toBeNull();
  });

  it("can be the candle right after the primary Break", async () => {
    MinuteCandle.docs = [0, 1, 2, 3].map((index) => candle(mirrored, index));

    await detectChoChs(MINUTE, 1);

    expect(TempMinuteChoch.docs[1].base.index).toBe(2);
  });
});
