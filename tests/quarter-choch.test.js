import axios from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DELETE as clearCandles } from "@/app/api/candles/clear/route";
import { DELETE as deleteChochs } from "@/app/api/chochs/[timeframe]/route";
import { POST as updateRoute } from "@/app/api/chochs/[timeframe]/update/route";
import Config from "@/models/config.model";
import FifteenMinuteCandle from "@/models/fifteen-minute-candle.model";
import FiveSecondCandle from "@/models/five-second-candle.model";
import MinuteCandle from "@/models/minute-candle.model";
import MinuteChoch from "@/models/minute-choch.model";
import QuarterChoch from "@/models/quarter-choch.model";
import TempMinuteChoch from "@/models/temp-minute-choch.model";
import TempQuarterChoch from "@/models/temp-quarter-choch.model";
import { initializeCandles } from "@/services/candles/initialize-candles.service";
import { updateCandles } from "@/services/candles/update-candles.service";
import { detectChoChs } from "@/services/chochs/choch-detector";
import { QUARTER } from "@/services/chochs/choch-timeframes";

vi.mock("axios", () => ({ default: { get: vi.fn() } }));
vi.mock("@/lib/mongodb", () => ({ default: async () => {} }));
vi.mock("@/lib/faraz", () => ({
  default: { url: "https://faraz.test", symbol: "TEST", headers: {} },
}));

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
const QUARTER_SECONDS = 900;

beforeEach(() => {
  for (const model of [
    Config,
    FifteenMinuteCandle,
    FiveSecondCandle,
    MinuteCandle,
    MinuteChoch,
    QuarterChoch,
    TempMinuteChoch,
    TempQuarterChoch,
  ]) {
    model.docs = [];
  }
});

describe.each(["bearish", "bullish"])("%s break order", (type) => {
  // Prices are written for the bearish flow; bullish is the mirror image.
  const candle = (time, index, [high, low]) => {
    const [h, l] = type === "bearish" ? [high, low] : [200 - low, 200 - high];
    return { index, time, open: l, high: h, low: l, close: h };
  };
  const BREAK_INDEX = 4;
  const BREAK_TIME = START + BREAK_INDEX * QUARTER_SECONDS;
  const BASE_FIRST = [[104, 100], [112, 105], [106, 98], [98, 93]];
  const EXTREME_FIRST = [[101, 97], [97, 93], [105, 95], [112, 104]];

  const saveQuarters = (rows) => {
    FifteenMinuteCandle.docs = rows.map((row, index) =>
      candle(START + index * QUARTER_SECONDS, index, row)
    );
    TempQuarterChoch.docs = [type, ""].map((docType, index) => {
      const doc = {
        name: index === 0 ? "primary" : "secondary",
        type: docType,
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
  };
  const saveMinutes = (from, rows) => {
    MinuteCandle.docs = Array.from({ length: 15 }, (_, index) =>
      candle(from + index * 60, index, rows[index] ?? [103, 101])
    );
  };

  const ROWS = [
    [108, 101],
    [110, 100], // Base
    [106, 98],
    [104, 95], // Min
    [112, 93], // Break, also below Min
  ];

  // The rule covers every M15 candle, so Break is tried as the last one and not.
  describe.each([
    ["last", ROWS],
    ["earlier", [...ROWS, [111, 97]]],
  ])("in the %s M15 candle", (_name, rows) => {
    beforeEach(() => saveQuarters(rows));

    it("finds a CHOCH when the M1 candles pass Base first", async () => {
      saveMinutes(BREAK_TIME, BASE_FIRST);
      const chochs = await detectChoChs(QUARTER);

      expect(chochs).toHaveLength(1);
      expect(chochs[0]).toMatchObject({ index: BREAK_INDEX, type });
      expect(chochs[0][type === "bearish" ? "min" : "max"].index).toBe(3);
    });

    it("moves Min/Max to Break when the M1 candles pass Min/Max first", async () => {
      saveMinutes(BREAK_TIME, EXTREME_FIRST);

      expect(await detectChoChs(QUARTER)).toEqual([]);
      expect(TempQuarterChoch.docs[0]).toMatchObject(
        type === "bearish"
          ? { breakMin: true, min: { index: BREAK_INDEX } }
          : { breakMax: true, max: { index: BREAK_INDEX } }
      );
    });

    it("ignores the M1 candles of the neighbouring quarters", async () => {
      saveMinutes(BREAK_TIME - QUARTER_SECONDS, BASE_FIRST);
      const before = MinuteCandle.docs;
      saveMinutes(BREAK_TIME + QUARTER_SECONDS, BASE_FIRST);
      MinuteCandle.docs = [...before, ...MinuteCandle.docs];

      // Nothing inside the quarter itself: Min/Max is assumed to come first.
      expect(await detectChoChs(QUARTER)).toEqual([]);
    });
  });
});

describe("with candles from Faraz", () => {
  // A repeatable random walk of one-minute candles; M15 is composed from them.
  const minutes = [];
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let index = 0, price = 10_000; index < 3000; index += 1) {
    const open = price;
    price += Math.round((random() - 0.5) * 40);
    minutes.push({
      t: START + index * 60,
      o: open,
      h: Math.max(open, price) + Math.round(random() * 10),
      l: Math.min(open, price) - Math.round(random() * 10),
      c: price,
      v: 1,
    });
  }
  const quarters = [];
  for (let index = 0; index < minutes.length; index += 15) {
    const group = minutes.slice(index, index + 15);
    quarters.push({
      t: group[0].t,
      o: group[0].o,
      h: Math.max(...group.map(({ h }) => h)),
      l: Math.min(...group.map(({ l }) => l)),
      c: group.at(-1).c,
      v: 15,
    });
  }

  const serveFeed = (url) => {
    const params = new URL(url).searchParams;
    const from = Number(params.get("from"));
    const now = Date.now() / 1000;
    const countMode = Number(params.get("countback")) > 0;
    const rows = { 1: minutes, 15: quarters, "5s": [] }[
      params.get("resolution")
    ].filter(({ t }) => t <= now && (countMode || t >= from));
    const result = Object.fromEntries(
      ["o", "h", "l", "c", "v", "t"].map((key) => [
        key,
        rows.map((row) => row[key]),
      ])
    );
    return Promise.resolve({ data: { result } });
  };
  const setQuarterCount = (count) =>
    vi.setSystemTime((START + count * QUARTER_SECONDS) * 1000);
  const context = (timeframe) => ({ params: Promise.resolve({ timeframe }) });
  const saved = () =>
    QuarterChoch.docs.map(({ index, type, base, min, max }) => [
      index,
      type,
      base?.index,
      min?.index,
      max?.index,
    ]);

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    axios.get.mockReset().mockImplementation(serveFeed);
  });
  afterEach(() => vi.useRealTimers());

  it("gives the same CHOCHs in one run and quarter by quarter", async () => {
    setQuarterCount(quarters.length);
    const result = await initializeCandles({ countback: 3000 });
    const atOnce = saved();

    expect(atOnce.length).toBeGreaterThan(3);
    expect(result.quarterChoch.inserted).toBe(atOnce.length);
    expect(Config.docs).toHaveLength(1);

    setQuarterCount(5);
    await initializeCandles({ countback: 3000 });
    for (let count = 6; count <= quarters.length; count += 1) {
      setQuarterCount(count);
      await updateCandles();
      await updateRoute(new Request("https://master.test"), context("quarter"));
    }

    expect(saved()).toEqual(atOnce);
  });

  it("deletes M15 CHOCHs alone, or with the candles", async () => {
    setQuarterCount(quarters.length);
    await initializeCandles({ countback: 3000 });
    const minuteCount = MinuteChoch.docs.length;

    await deleteChochs(new Request("https://master.test"), context("quarter"));
    expect(QuarterChoch.docs).toEqual([]);
    expect(TempQuarterChoch.docs).toEqual([]);
    expect(Config.docs[0].lastQuarterChochCheckIndex).toBe(0);
    expect(MinuteChoch.docs).toHaveLength(minuteCount);

    await updateRoute(new Request("https://master.test"), context("quarter"));
    const count = QuarterChoch.docs.length;
    expect(count).toBeGreaterThan(0);

    const { deleted } = await (await clearCandles()).json();
    expect(deleted.quarterChochs).toBe(count);
    expect(QuarterChoch.docs).toEqual([]);
  });

  it("refuses an unknown timeframe", async () => {
    const response = await updateRoute(
      new Request("https://master.test"),
      context("hour")
    );
    expect(response.status).toBe(404);
  });
});
