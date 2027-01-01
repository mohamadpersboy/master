import { beforeEach, describe, expect, it, vi } from "vitest";

import FiveSecondCandle from "@/models/five-second-candle.model";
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

// [high, low] for a first bearish CHOCH; the opposite case is its mirror image.
const FIRST_CHOCH = [
  [108, 101],
  [110, 100], // Base
  [106, 98],
  [104, 95], // Min
  [112, 97], // Break
  [114, 99], // Max
  [105, 94], // CHOCH, below Min
];
const AFTER = [
  [106, 95], // higher low, but the CHOCH candle before it cannot be Base
  [113, 98], // higher low: Base is set on the previous candle
  [115, 104], // passes Max while still waiting for Break
];

function setCandles(type, rows) {
  MinuteCandle.docs = rows.map(([high, low], index) => {
    const [h, l] =
      type === "bearish" ? [high, low] : [MIRROR - low, MIRROR - high];
    return { index, time: index * 60, open: l, high: h, low: l, close: h };
  });
}

function setStartingType(type) {
  TempMinuteChoch.docs = ["primary", "secondary"].map((name) => {
    const doc = {
      name,
      type: name === "primary" ? type : "",
      base: null,
      break: null,
      min: null,
      max: null,
      bullishCh: null,
      bearishCh: null,
      breakMin: false,
      breakMax: false,
      save: async () => doc,
    };
    return doc;
  });
}

const summary = (chochs) => chochs.map(({ index, type }) => [index, type]);

beforeEach(() => {
  FiveSecondCandle.docs = [];
  MinuteChoch.docs = [];
});

describe.each([
  ["bearish", "bullish", "bullishCh", "bearishCh", "min"],
  ["bullish", "bearish", "bearishCh", "bullishCh", "max"],
])("Special CHOCH after a %s CHOCH", (first, special, ch, lastCh, extreme) => {
  const expected = [
    [6, first],
    [9, special],
  ];

  it("is found after Base is set, within one run", async () => {
    setStartingType(first);
    setCandles(first, [...FIRST_CHOCH, ...AFTER]);

    const chochs = await detectChoChs(MINUTE, 0);

    expect(summary(chochs)).toEqual(expected);
    expect(chochs[1].base).toBeNull();
    expect(chochs[1][ch].index).toBe(9);
    expect(chochs[1][lastCh].index).toBe(6);
    // The CHOCH candle itself is the lowest (highest) one since then.
    expect(chochs[1][extreme].index).toBe(6);
    expect(TempMinuteChoch.docs[0].type).toBe(first);
  });

  it("is the same when candles are checked one by one", async () => {
    setStartingType(first);
    const rows = [...FIRST_CHOCH, ...AFTER];

    for (let count = 1; count <= rows.length; count += 1) {
      setCandles(first, rows.slice(0, count));
      MinuteChoch.docs.push(...(await detectChoChs(MINUTE, count - 2)));
    }

    expect(summary(MinuteChoch.docs)).toEqual(expected);
  });

  it("is not found when price only reaches the last Min/Max", async () => {
    setStartingType(first);
    setCandles(first, [...FIRST_CHOCH, ...AFTER.slice(0, 2), [114, 104]]);

    expect(summary(await detectChoChs(MINUTE, 0))).toEqual([[6, first]]);
  });
});
