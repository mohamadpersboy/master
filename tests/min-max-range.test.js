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

/** rows: [high, low]. The bullish case is the mirror image of the bearish one. */
function setCandles(rows, { firstIndex = 0, mirrored = false } = {}) {
  MinuteCandle.docs = rows.map(([high, low], position) => {
    const [h, l] = mirrored ? [MIRROR - low, MIRROR - high] : [high, low];
    const index = firstIndex + position;
    return { index, time: index * 60, open: l, high: h, low: l, close: h };
  });
}

const roles = (choch) =>
  Object.fromEntries(
    ["type", "base", "break", "min", "max", "bullishCh", "bearishCh"]
      .filter((key) => choch[key])
      .map((key) => [key, choch[key].index ?? choch[key]])
  );

beforeEach(() => {
  MinuteChoch.docs = [];
  TempMinuteChoch.docs = [];
});

it("makes the Special CHOCH on the candle right after the last CH", async () => {
  // Real M1 candles 489 to 499: 498 passes the Max of 493, and 497 is the low.
  setCandles(
    [
      [1.07381, 1.07367],
      [1.07385, 1.07375],
      [1.073825, 1.073745],
      [1.073895, 1.0738],
      [1.07394, 1.07387],
      [1.07391, 1.07385],
      [1.07392, 1.073835],
      [1.07387, 1.0738],
      [1.07389, 1.07371],
      [1.073995, 1.073835],
      [1.074155, 1.073975],
    ],
    { firstIndex: 489 }
  );
  MinuteChoch.docs = [
    { index: 489, type: "bullish", bullishCh: MinuteCandle.docs[0] },
  ];

  const chochs = await detectChoChs(MINUTE, 489);

  expect(chochs.map(roles)).toEqual([
    { type: "bearish", base: 490, break: 492, min: 491, max: 493, bearishCh: 497 },
    { type: "bullish", bearishCh: 497, min: 497, bullishCh: 498 },
  ]);
});

describe.each([
  ["bearish", false, { min: "min", max: "max", ch: "bearishCh", next: "bullishCh" }],
  ["bullish", true, { min: "max", max: "min", ch: "bullishCh", next: "bearishCh" }],
])("The extreme after Break in a %s CHOCH", (type, mirrored, names) => {
  const START = [
    [108, 101],
    [110, 100], // Base
    [106, 98],
    [104, 95], // Min
    [116, 97], // Break
  ];

  it("is the Break candle when no later one goes further", async () => {
    setCandles([...START, [114, 99], [105, 94]], { mirrored });

    const [choch] = await detectChoChs(MINUTE, 0);

    expect(choch.type).toBe(type);
    expect(choch[names.ch].index).toBe(6);
    expect(choch[names.max].index).toBe(4);
  });

  it("exists when the CH comes right after Break, so a Special can follow", async () => {
    setCandles([...START, [105, 94], [117, 96]], { mirrored });

    const chochs = await detectChoChs(MINUTE, 0);

    expect(chochs).toHaveLength(2);
    expect(chochs[0][names.max].index).toBe(4);
    expect(chochs[1].base).toBeNull();
    expect(chochs[1][names.next].index).toBe(6);
    expect(chochs[1][names.min].index).toBe(5);
  });
});
