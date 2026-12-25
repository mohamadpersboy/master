import { beforeEach, describe, expect, it, vi } from "vitest";

import Config from "@/models/config.model";
import FifteenMinuteCandle from "@/models/fifteen-minute-candle.model";
import QuarterChoch from "@/models/quarter-choch.model";
import TempQuarterChoch from "@/models/temp-quarter-choch.model";
import { QUARTER } from "@/services/chochs/choch-timeframes";
import updateChochs from "@/services/chochs/update-chochs.service";

const fakeModel = vi.hoisted(() => async () => {
  const { createFakeModel } = await import("./helpers/fake-model");
  return { default: createFakeModel() };
});

vi.mock("@/models/bos.model", fakeModel);
vi.mock("@/models/bos-state.model", fakeModel);
vi.mock("@/models/config.model", fakeModel);
vi.mock("@/models/fifteen-minute-candle.model", fakeModel);
vi.mock("@/models/minute-candle.model", fakeModel);
vi.mock("@/models/quarter-choch.model", fakeModel);
vi.mock("@/models/temp-quarter-choch.model", fakeModel);

const MIRROR = 200;

// [high, low] of a market that never returns above its first candles.
const FALLING = [
  [120, 110],
  [118, 108],
  [112, 104],
  [110, 100], // Base of the bullish structure
  [115, 103], // Max
  [109, 96], // Break
  [108, 97],
  [117, 101], // CHOCH, above Max
  [113, 99],
  [111, 95], // Special CHOCH, below the Min of the first one
];

function setCandles(market, rows) {
  FifteenMinuteCandle.docs = rows.map(([high, low], index) => {
    const [h, l] =
      market === "falling" ? [high, low] : [MIRROR - low, MIRROR - high];
    return { index, time: index * 900, open: l, high: h, low: l, close: h };
  });
}

const saved = () => QuarterChoch.docs.map(({ index, type }) => [index, type]);

beforeEach(() => {
  for (const model of [Config, QuarterChoch, TempQuarterChoch]) model.docs = [];
});

describe.each([
  ["falling", "bullish", "bearish"],
  ["rising", "bearish", "bullish"],
])("in a %s market", (market, first, second) => {
  const expected = [
    [7, first],
    [9, second],
  ];

  it("finds the first CHOCH and goes on from it", async () => {
    setCandles(market, FALLING);
    await updateChochs(QUARTER);

    expect(saved()).toEqual(expected);
    expect(QuarterChoch.docs[0].base.index).toBe(3);
    expect(TempQuarterChoch.docs.map(({ type }) => type)).toEqual([first, ""]);
  });

  it("finds the same CHOCHs candle by candle", async () => {
    for (let count = 1; count <= FALLING.length; count += 1) {
      setCandles(market, FALLING.slice(0, count));
      await updateChochs(QUARTER);
    }

    expect(saved()).toEqual(expected);
  });
});
