import { beforeEach, describe, expect, it, vi } from "vitest";

import { GET as getChartBos } from "@/app/api/chart/bos/route";
import { POST as updateRoute } from "@/app/api/bos/update/route";
import Bos from "@/models/bos.model";
import BosState from "@/models/bos-state.model";
import Config from "@/models/config.model";
import FifteenMinuteCandle from "@/models/fifteen-minute-candle.model";
import MinuteCandle from "@/models/minute-candle.model";
import MinuteChoch from "@/models/minute-choch.model";
import QuarterChoch from "@/models/quarter-choch.model";
import TempMinuteChoch from "@/models/temp-minute-choch.model";
import TempQuarterChoch from "@/models/temp-quarter-choch.model";
import { detectBos } from "@/services/bos/bos-detector";
import updateBos from "@/services/bos/update-bos.service";
import { MINUTE, QUARTER } from "@/services/chochs/choch-timeframes";
import resetChochs from "@/services/chochs/reset-chochs.service";
import updateChochs from "@/services/chochs/update-chochs.service";

vi.mock("@/lib/mongodb", () => ({ default: async () => {} }));

const fakeModel = vi.hoisted(() => async () => {
  const { createFakeModel } = await import("./helpers/fake-model");
  return { default: createFakeModel() };
});

vi.mock("@/models/bos.model", fakeModel);
vi.mock("@/models/bos-state.model", fakeModel);
vi.mock("@/models/config.model", fakeModel);
vi.mock("@/models/fifteen-minute-candle.model", fakeModel);
vi.mock("@/models/five-second-candle.model", fakeModel);
vi.mock("@/models/minute-candle.model", fakeModel);
vi.mock("@/models/minute-choch.model", fakeModel);
vi.mock("@/models/quarter-choch.model", fakeModel);
vi.mock("@/models/temp-minute-choch.model", fakeModel);
vi.mock("@/models/temp-quarter-choch.model", fakeModel);

const START = 1_800_000_000;

describe.each(["bearish", "bullish"])("%s", (type) => {
  // Prices are written for the bearish flow; bullish is the mirror image.
  const bearish = type === "bearish";
  const opposite = bearish ? "bullish" : "bearish";
  const [near, far] = bearish ? ["min", "max"] : ["max", "min"];

  const toCandles = (rows) =>
    rows.map(([high, low, close], index) => {
      const [h, l, c] = bearish
        ? [high, low, close]
        : [200 - low, 200 - high, 200 - close];
      return { index, time: START + index * 60, open: c, high: h, low: l, close: c };
    });

  // CHOCHs complete on 1 (high at 0) and 4 (low at 3): levels 120 and 90.
  const OPENING = [
    [120, 110, 112],
    [112, 100, 101],
    [101, 95, 96],
    [96, 90, 92],
    [100, 92, 99],
  ];
  const run = (rows, { later = [], quarterChochs = [], special = false } = {}) => {
    const candles = toCandles([...OPENING, ...rows]);
    const chochs = [
      { index: 1, type, break: candles[0], [far]: candles[0], [`${type}Ch`]: candles[1] },
      { index: 4, type: opposite, break: special ? null : candles[3], [near]: candles[3] },
      ...later.map(({ index, nearIndex }) => ({
        index,
        type: opposite,
        break: candles[nearIndex],
        [near]: candles[nearIndex],
      })),
    ];
    return detectBos({ candles, chochs, quarterChochs });
  };
  const summary = ({ bos }) => bos.map((one) => [one.type, one.open.index, one.index]);

  it("needs a close beyond the level; a wick only moves it", () => {
    const { bos } = run([
      [95, 88, 91], // wick below 90
      [94, 89, 89], // closes below 90 but not below the wick
      [92, 85, 87],
    ]);

    expect(bos).toHaveLength(1);
    expect(bos[0]).toMatchObject({
      type,
      open: { index: 3 },
      update: { index: 5 },
      close: { index: 7 },
      [near]: { index: 3 },
      [far]: { index: 4 },
      return: false,
    });
  });

  it("does not use the levels before their CHOCHs are complete", () => {
    // Candles 0 to 3 are far from the levels and would break them.
    const candles = toCandles([...OPENING.map((row) => [...row]), [95, 91, 92]]);
    candles[2] = { ...candles[2], close: bearish ? 50 : 150 };
    const { bos } = detectBos({
      candles,
      chochs: [
        { index: 1, type, break: candles[0], [far]: candles[0] },
        { index: 4, type: opposite, break: candles[3], [near]: candles[3] },
      ],
      quarterChochs: [],
    });

    expect(bos).toEqual([]);
  });

  it("makes the next level at a 50% retrace of the move", () => {
    const result = run([
      [92, 80, 82], // BOS; the high after the level is 100 at 4
      [89, 78, 80], // new low: 50% is 89, but in the same candle
      [88, 81, 87], // below 89
      [89, 82, 84], // reaches 89: level 78
      [84, 76, 77], // BOS
    ]);

    expect(summary(result)).toEqual([
      [type, 3, 5],
      [type, 6, 9],
    ]);
    expect(result.bos[1]).toMatchObject({
      standard: true,
      // Between the high at 4 (100) and the low at 6 (78).
      percents50: bearish ? 89 : 111,
      start: { index: 4 },
    });
  });

  it("has no level without a retrace", () => {
    expect(
      summary(run([[92, 80, 82], [85, 75, 76], [78, 70, 71]]))
    ).toEqual([[type, 3, 5]]);
  });

  it("takes the level of a CHOCH before the 50%, as not standard", () => {
    const rows = [
      [92, 80, 82], // BOS
      [83, 78, 81],
      [87, 80, 86], // CHOCH against the move, 50% is 89
    ];
    const later = [{ index: 7, nearIndex: 6 }];

    expect(run([...rows, [86, 76, 77]], { later }).bos[1]).toMatchObject({
      open: { index: 6 },
      standard: false,
      percents50: null,
      start: null,
    });
    // Price reaches the 50% before the break.
    expect(run([...rows, [90, 80, 81], [82, 76, 77]], { later }).bos[1]).toMatchObject({
      open: { index: 6 },
      standard: true,
    });
  });

  it("makes the far end of the move the opposite level, and marks a return", () => {
    const { bos } = run([
      [92, 80, 82], // BOS; opposite level 100 at 4
      [103, 81, 99], // wick above 100
      [104, 95, 104],
    ]);

    expect(bos[1]).toMatchObject({
      type: opposite,
      open: { index: 4 },
      update: { index: 6 },
      index: 7,
      // The low between the level and the break.
      [near]: { index: 5 },
      return: true,
      standard: true,
    });
  });

  it("starts from one level after a Special CHOCH", () => {
    const { bos, state } = run([[99, 91, 95]], { special: true });

    expect(bos).toEqual([]);
    expect(state[type]).toMatchObject({ open: { index: 3 }, standard: true });
  });

  it("matches with the last M15 CHOCH that was complete at the close", () => {
    const quarter = (chochType, time) => ({
      type: chochType,
      [`${chochType}Ch`]: { time },
    });
    const closeEnd = START + 6 * 60;
    const matched = (quarterChochs) =>
      run([[92, 80, 82]], { quarterChochs }).bos[0].isMatched;

    expect(matched([])).toBe(false);
    expect(matched([quarter(type, closeEnd - 900)])).toBe(true);
    // Its M15 candle closes a minute after the BOS.
    expect(matched([quarter(type, closeEnd - 840)])).toBe(false);
    expect(
      matched([quarter(type, closeEnd - 1800), quarter(opposite, closeEnd - 900)])
    ).toBe(false);
  });
});

describe("saved BOSs", () => {
  // A repeatable random walk of one-minute candles; M15 is composed from them.
  let seed = 11;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const minutes = [];
  for (let index = 0, price = 10_000; index < 3000; index += 1) {
    const open = price;
    price += Math.round((random() - 0.5) * 40);
    minutes.push({
      index,
      time: START + index * 60,
      open,
      close: price,
      high: Math.max(open, price) + Math.round(random() * 10),
      low: Math.min(open, price) - Math.round(random() * 10),
    });
  }
  const quarters = Array.from({ length: 200 }, (_, index) => {
    const group = minutes.slice(index * 15, index * 15 + 15);
    return {
      index,
      time: group[0].time,
      open: group[0].open,
      close: group.at(-1).close,
      high: Math.max(...group.map(({ high }) => high)),
      low: Math.min(...group.map(({ low }) => low)),
    };
  });
  const updateTo = async (minuteCount) => {
    MinuteCandle.docs = minutes.slice(0, minuteCount);
    FifteenMinuteCandle.docs = quarters.slice(0, Math.floor(minuteCount / 15));
    await updateChochs(MINUTE);
    await updateChochs(QUARTER);
    return (await updateRoute()).json();
  };
  const saved = () =>
    Bos.docs.map((bos) => [
      bos.type,
      bos.open.index,
      bos.update?.index,
      bos.index,
      bos.min.index,
      bos.max.index,
      bos.percents50,
      bos.standard,
      bos.return,
      bos.isMatched,
      bos.fvg,
    ]);

  beforeEach(() => {
    for (const model of [
      Bos,
      BosState,
      Config,
      FifteenMinuteCandle,
      MinuteCandle,
      MinuteChoch,
      QuarterChoch,
      TempMinuteChoch,
      TempQuarterChoch,
    ]) {
      model.docs = [];
    }
  });

  it("are the same in one run and in many small ones", async () => {
    await updateTo(minutes.length);
    const atOnce = saved();
    expect(atOnce.length).toBeGreaterThan(20);
    // Every flag occurs both ways, so the comparison covers them.
    for (const column of [7, 8, 9]) {
      expect(new Set(atOnce.map((row) => row[column])).size).toBe(2);
    }

    for (const model of [Bos, BosState, Config, MinuteChoch, QuarterChoch, TempMinuteChoch, TempQuarterChoch]) {
      model.docs = [];
    }
    for (let count = 100; count <= minutes.length; count += 1) await updateTo(count);

    expect(saved()).toEqual(atOnce);
    // Thousands of runs: slow on a busy machine.
  }, 20_000);

  it("are not detected beyond the checked CHOCHs", async () => {
    await updateTo(1000);
    MinuteCandle.docs = minutes.slice(0, 1500);

    expect(await updateBos()).toMatchObject({ detected: 0, lastCheckedIndex: 999 });
  });

  it.each([MINUTE, QUARTER])("are deleted with the CHOCHs", async (timeframe) => {
    await updateTo(1000);
    expect(Bos.docs.length).toBeGreaterThan(0);

    await resetChochs(timeframe);
    expect([Bos.docs, BosState.docs]).toEqual([[], []]);
  });

  it("are given to the chart with their price and the open levels", async () => {
    await updateTo(1000);
    const { bos, levels } = await (await getChartBos()).json();
    const last = Bos.docs.at(-1);

    expect(bos).toHaveLength(Bos.docs.length);
    const source = last.update ?? last.open;
    expect(bos[0]).toMatchObject({
      index: last.index,
      price: last.type === "bearish" ? source.low : source.high,
      from: { time: source.time },
      candles: { close: { time: last.close.time } },
    });
    expect(levels.length).toBeGreaterThan(0);
    // With and without an FVG, in the same order as saved.
    const fvgs = Bos.docs.map(({ fvg }) => fvg).reverse();
    expect(new Set(fvgs.map(Boolean)).size).toBe(2);
    expect(bos.map(({ candles }) => candles.fvg ?? null)).toEqual(fvgs);
  });
});
