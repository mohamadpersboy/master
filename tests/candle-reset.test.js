import axios from "axios";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { DELETE as clearCandles } from "@/app/api/candles/clear/route";
import Config from "@/models/config.model";
import MinuteCandle from "@/models/minute-candle.model";
import MinuteChoch from "@/models/minute-choch.model";
import TempMinuteChoch from "@/models/temp-minute-choch.model";
import { initializeCandles } from "@/services/candles/initialize-candles.service";
import { updateCandles } from "@/services/candles/update-candles.service";
import { MINUTE } from "@/services/chochs/choch-timeframes";
import updateChochs from "@/services/chochs/update-chochs.service";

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

// A bullish CHOCH on the fifth candle and a Special bearish one on the seventh;
// then two quiet ones.
const ROWS = [
  [108, 101],
  [110, 100],
  [106, 98],
  [104, 95],
  [112, 97],
  [114, 99],
  [105, 94],
  [104, 95],
  [103, 96],
];

let minutes;

function serveFeed(url) {
  const params = new URL(url).searchParams;
  const from = Number(params.get("from"));
  const countMode = Number(params.get("countback")) > 0;
  const rows = {
    1: minutes,
    15: [{ time: START - 900, high: 1, low: 1 }],
    "5s": [],
  }[params.get("resolution")].filter(({ time }) => countMode || time >= from);

  return Promise.resolve({
    data: {
      result: {
        o: rows.map((row) => row.low),
        h: rows.map((row) => row.high),
        l: rows.map((row) => row.low),
        c: rows.map((row) => row.high),
        v: rows.map(() => 1),
        t: rows.map((row) => row.time),
      },
    },
  });
}

const setMinutes = (rows, firstTime = START) => {
  minutes = rows.map(([high, low], index) => ({
    time: firstTime + index * 60,
    high,
    low,
  }));
  vi.setSystemTime((firstTime + rows.length * 60) * 1000);
};

const savedChochs = () =>
  MinuteChoch.docs.map((choch) => [
    choch.index,
    choch.type,
    choch[`${choch.type}Ch`].time,
  ]);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  axios.get.mockReset().mockImplementation(serveFeed);
  for (const model of [Config, MinuteCandle, MinuteChoch, TempMinuteChoch]) {
    model.docs = [];
  }
});

afterEach(() => vi.useRealTimers());

// initialize needs an M15 candle at or after the quarter of its oldest minute.
const LEADING = [[107, 100]];

it("initialize detects CHOCHs again on the renumbered candles", async () => {
  setMinutes([[106, 99], ...LEADING, ...ROWS], START - 120);
  await initializeCandles({ countback: 20 });
  expect(savedChochs()).toEqual([
    [6, "bullish", START + 240],
    [8, "bearish", START + 360],
  ]);

  // The same candles again, without the oldest one: every index moves by one.
  setMinutes([...LEADING, ...ROWS], START - 60);
  const result = await initializeCandles({ countback: 20 });

  expect(savedChochs()).toEqual([
    [5, "bullish", START + 240],
    [7, "bearish", START + 360],
  ]);
  expect(result.minuteChoch).toEqual({ detected: 2, inserted: 2 });
  expect(Config.docs[0].lastMinuteChochCheckIndex).toBe(9);
});

it("clear deletes CHOCHs and the detection state with the candles", async () => {
  setMinutes([...LEADING, ...ROWS], START - 60);
  await initializeCandles({ countback: 20 });

  const response = await clearCandles();

  expect((await response.json()).deleted.minuteChochs).toBe(2);
  expect(MinuteCandle.docs).toEqual([]);
  expect(MinuteChoch.docs).toEqual([]);
  expect(TempMinuteChoch.docs).toEqual([]);
  expect(Config.docs[0].lastMinuteChochCheckIndex).toBe(0);
});

it("adding a new closed candle keeps the saved CHOCHs", async () => {
  setMinutes([...LEADING, ...ROWS], START - 60);
  await initializeCandles({ countback: 20 });
  const before = savedChochs();

  setMinutes([...LEADING, ...ROWS, [103, 97]], START - 60);
  await updateCandles();
  const result = await updateChochs(MINUTE);

  expect(MinuteCandle.docs).toHaveLength(11);
  expect(result.fromIndex).toBe(9);
  expect(savedChochs()).toEqual(before);
});

it("an interrupted first run leaves nothing behind for the next one", async () => {
  setMinutes([...LEADING, ...ROWS], START - 60);
  await initializeCandles({ countback: 20 });
  const expected = savedChochs();

  // Saved results and state, but the checkpoint was never moved.
  Config.docs[0].lastMinuteChochCheckIndex = 0;
  await updateChochs(MINUTE);

  expect(savedChochs()).toEqual(expected);
});

it("detects everything again after the rules change, and only then", async () => {
  setMinutes([...LEADING, ...ROWS], START - 60);
  await initializeCandles({ countback: 20 });
  const expected = savedChochs();
  expect((await updateChochs(MINUTE)).fromIndex).toBe(9);

  // Saved by an older version, without the first CHOCH.
  Config.docs[0].minuteChochRulesVersion = 0;
  MinuteChoch.docs.shift();
  const result = await updateChochs(MINUTE);

  expect(result.fromIndex).toBe(0);
  expect(savedChochs()).toEqual(expected);
  expect(Config.docs[0].lastMinuteChochCheckIndex).toBe(9);
  expect((await updateChochs(MINUTE)).fromIndex).toBe(9);
});
