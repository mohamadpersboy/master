import axios from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import Config from "@/models/config.model";
import FifteenMinuteCandle from "@/models/fifteen-minute-candle.model";
import FiveSecondCandle from "@/models/five-second-candle.model";
import MinuteCandle from "@/models/minute-candle.model";
import MinuteChoch from "@/models/minute-choch.model";
import TempMinuteChoch from "@/models/temp-minute-choch.model";
import {
  clearInitializedCandleSnapshots,
  initializeCandles,
} from "@/services/candles/initialize-candles.service";
import { updateCandles } from "@/services/candles/update-candles.service";
import { detectChoChs } from "@/services/chochs/choch-detector";
import { MINUTE } from "@/services/chochs/choch-timeframes";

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
// Minute 4 breaks both Base (minute 1) and Min/Max (minute 3).
const BREAK_TIME = START + 4 * 60;
const NEXT_TIME = BREAK_TIME + 60;

const MIRROR = 200;

// Prices are written for the bearish flow; bullish is the exact mirror image.
function candle(type, time, high, low) {
  const [h, l] =
    type === "bearish" ? [high, low] : [MIRROR - low, MIRROR - high];
  return { time, open: l, high: h, low: l, close: h, value: 1 };
}

function minutes(type) {
  return [
    [108, 101],
    [110, 100], // Base
    [106, 98],
    [104, 95], // Min
    [112, 93], // Break, also below Min
  ].map(([high, low], index) => candle(type, START + index * 60, high, low));
}

function fiveSeconds(type, start, ranges) {
  return Array.from({ length: 12 }, (_, index) =>
    candle(type, start + index * 5, ...(ranges[index] ?? [103, 101]))
  );
}

const BASE_THEN_EXTREME = [[104, 100], [112, 105], [106, 98], [98, 93]];
const EXTREME_THEN_BASE = [[101, 97], [97, 93], [105, 95], [112, 104]];

let feed;

// Like Faraz: ignores "to" and returns everything from "from" until now.
function serveFeed(url) {
  const params = new URL(url).searchParams;
  const from = Number(params.get("from"));
  const now = Math.floor(Date.now() / 1000);
  const countMode = Number(params.get("countback")) > 0;
  const rows = feed[params.get("resolution")].filter(
    ({ time }) => (countMode || time >= from) && time <= now
  );
  const column = (key) => rows.map((row) => row[key]);

  return Promise.resolve({
    data: {
      result: {
        o: column("open"),
        h: column("high"),
        l: column("low"),
        c: column("close"),
        v: column("value"),
        t: column("time"),
      },
    },
  });
}

function setup(type, { saved = 4, breakMinute, nextMinute = [] }) {
  const all = minutes(type);
  MinuteCandle.docs = all
    .slice(0, saved)
    .map((item, index) => ({ ...item, index }));
  FifteenMinuteCandle.docs = [{ ...all[0], index: 0, time: START - 900 }];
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
  feed = {
    1: all,
    15: [{ ...all[0], time: START - 900 }],
    "5s": [
      ...fiveSeconds(type, BREAK_TIME, breakMinute),
      ...fiveSeconds(type, NEXT_TIME, nextMinute),
    ],
  };
}

const at = (seconds) => vi.setSystemTime(seconds * 1000);
const savedTimes = () => FiveSecondCandle.docs.map(({ time }) => time);
const breakMinuteTimes = Array.from({ length: 12 }, (_, i) => BREAK_TIME + i * 5);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  axios.get.mockReset().mockImplementation(serveFeed);
  clearInitializedCandleSnapshots();
  Config.docs = [];
  FiveSecondCandle.docs = [];
  MinuteChoch.docs = [];
});

afterEach(() => vi.useRealTimers());

describe("five-second candles of the latest closed minute", () => {
  it.each([0, 2, 30, 59])(
    "update keeps exactly its 12 candles when run %i seconds late",
    async (delay) => {
      setup("bearish", { breakMinute: BASE_THEN_EXTREME });
      at(NEXT_TIME + delay);

      await updateCandles();

      expect(savedTimes()).toEqual(breakMinuteTimes);
      const request = axios.get.mock.calls
        .map(([url]) => new URL(url).searchParams)
        .find((params) => params.get("resolution") === "5s");
      expect(request.get("from")).toBe(String(BREAK_TIME));
    }
  );

  it("initialize keeps the same 12 candles", async () => {
    setup("bearish", { breakMinute: BASE_THEN_EXTREME });
    // initialize needs one completed M15 candle covering the oldest minute.
    feed[1].unshift(candle("bearish", START - 60, 108, 101));
    at(NEXT_TIME + 30);

    await initializeCandles({ countback: 10 });

    expect(savedTimes()).toEqual(breakMinuteTimes);
  });

  it("does not fill a missing candle from the next minute", async () => {
    setup("bearish", { breakMinute: BASE_THEN_EXTREME });
    feed["5s"].splice(6, 1);
    at(NEXT_TIME + 30);

    await updateCandles();

    expect(savedTimes()).toEqual(
      breakMinuteTimes.filter((time) => time !== BREAK_TIME + 30)
    );
  });
});

describe("saved five-second candles", () => {
  it("are replaced when a newer minute closes", async () => {
    setup("bearish", { breakMinute: BASE_THEN_EXTREME });
    at(NEXT_TIME + 2);
    await updateCandles();
    feed[1].push(candle("bearish", NEXT_TIME, 108, 100));
    at(NEXT_TIME + 62);
    await updateCandles();

    expect(savedTimes()).toEqual(breakMinuteTimes.map((time) => time + 60));
  });

  it("are not duplicated when the same minute is updated twice", async () => {
    setup("bearish", { breakMinute: BASE_THEN_EXTREME });
    at(NEXT_TIME + 2);
    await updateCandles();
    at(NEXT_TIME + 30);
    await updateCandles();

    expect(savedTimes()).toEqual(breakMinuteTimes);
  });
});

describe.each([
  ["bearish", "min", "breakMin", "bullish"],
  ["bullish", "max", "breakMax", "bearish"],
])("%s break order", (type, extreme, flag, nextType) => {
  const primary = () => TempMinuteChoch.docs[0];

  function expectChoch(chochs) {
    expect(chochs).toHaveLength(1);
    expect(chochs[0]).toMatchObject({ type, index: 4 });
    expect(chochs[0][extreme].index).toBe(3);
    // Break is also the CH, so it is the only candle the other side can have.
    expect(chochs[0][extreme === "min" ? "max" : "min"].index).toBe(4);
    expect(primary().type).toBe(nextType);
  }

  function expectMovedExtreme(chochs) {
    expect(chochs).toEqual([]);
    expect(primary().type).toBe(type);
    expect(primary()[extreme].index).toBe(4);
    expect(primary()[flag]).toBe(true);
  }

  // The next minute always shows the opposite order, to expose a wrong pairing.
  it.each([2, 30, 59])("Base first is a CHOCH (%i s late)", async (delay) => {
    setup(type, {
      breakMinute: BASE_THEN_EXTREME,
      nextMinute: EXTREME_THEN_BASE,
    });
    at(NEXT_TIME + delay);
    await updateCandles();

    expectChoch(await detectChoChs(MINUTE, 0));
  });

  it.each([2, 30, 59])(
    "Min/Max first only moves it (%i s late)",
    async (delay) => {
      setup(type, {
        breakMinute: EXTREME_THEN_BASE,
        nextMinute: BASE_THEN_EXTREME,
      });
      at(NEXT_TIME + delay);
      await updateCandles();

      expectMovedExtreme(await detectChoChs(MINUTE, 0));
    }
  );

  it("both in one five-second candle counts as Base first", async () => {
    setup(type, { breakMinute: [[112, 93]] });
    at(NEXT_TIME + 2);
    await updateCandles();

    expectChoch(await detectChoChs(MINUTE, 0));
  });

  it("an exact touch of Base counts as breaking it", async () => {
    setup(type, { breakMinute: [[110, 104], [98, 93], [112, 104]] });
    at(NEXT_TIME + 2);
    await updateCandles();

    expectChoch(await detectChoChs(MINUTE, 0));
  });

  it("an exact touch of Min/Max counts as breaking it", async () => {
    setup(type, { breakMinute: [[101, 95], [112, 104], [98, 93]] });
    at(NEXT_TIME + 2);
    await updateCandles();

    expectMovedExtreme(await detectChoChs(MINUTE, 0));
  });

  it("assumes Min/Max first when no five-second candles exist", async () => {
    setup(type, { breakMinute: BASE_THEN_EXTREME });
    feed["5s"] = [];
    at(NEXT_TIME + 2);
    await updateCandles();

    expectMovedExtreme(await detectChoChs(MINUTE, 0));
  });

  it("assumes Min/Max first when the candles cannot settle it", async () => {
    setup(type, { breakMinute: [] });
    at(NEXT_TIME + 2);
    await updateCandles();

    expectMovedExtreme(await detectChoChs(MINUTE, 0));
  });

  it("assumes Min/Max first for a minute that is not the latest", async () => {
    setup(type, {
      breakMinute: BASE_THEN_EXTREME,
      nextMinute: BASE_THEN_EXTREME,
    });
    feed[1].push(candle(type, NEXT_TIME, 108, 100));
    at(NEXT_TIME + 62);
    await updateCandles();

    expectMovedExtreme(await detectChoChs(MINUTE, 0));
  });

  it("still finds the candles after server memory is lost", async () => {
    setup(type, { breakMinute: BASE_THEN_EXTREME });
    at(NEXT_TIME + 2);
    await updateCandles();
    clearInitializedCandleSnapshots();

    expectChoch(await detectChoChs(MINUTE, 0));
  });

  it("ignores saved candles that belong to an older minute", async () => {
    setup(type, { breakMinute: BASE_THEN_EXTREME });
    feed["5s"] = fiveSeconds(type, BREAK_TIME - 60, BASE_THEN_EXTREME);
    MinuteCandle.docs = MinuteCandle.docs.slice(0, 4);
    at(BREAK_TIME + 2);
    await updateCandles();
    MinuteCandle.docs.push({ ...feed[1][4], index: 4 });

    expectMovedExtreme(await detectChoChs(MINUTE, 0));
  });
});
