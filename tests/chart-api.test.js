import { beforeEach, expect, it, vi } from "vitest";

import { GET as getCandles } from "@/app/api/chart/candles/route";
import { GET as getChochs } from "@/app/api/chart/chochs/route";
import MinuteCandle from "@/models/minute-candle.model";
import FifteenMinuteCandle from "@/models/fifteen-minute-candle.model";
import MinuteChoch from "@/models/minute-choch.model";
import QuarterChoch from "@/models/quarter-choch.model";
import TempMinuteChoch from "@/models/temp-minute-choch.model";

vi.mock("@/lib/mongodb", () => ({ default: async () => {} }));

const fakeModel = vi.hoisted(() => async () => {
  const { createFakeModel } = await import("./helpers/fake-model");
  return { default: createFakeModel() };
});

vi.mock("@/models/bos.model", fakeModel);
vi.mock("@/models/bos-state.model", fakeModel);
vi.mock("@/models/config.model", fakeModel);
vi.mock("@/models/five-second-candle.model", fakeModel);
vi.mock("@/models/fifteen-minute-candle.model", fakeModel);
vi.mock("@/models/minute-candle.model", fakeModel);
vi.mock("@/models/quarter-choch.model", fakeModel);
vi.mock("@/models/temp-quarter-choch.model", fakeModel);
vi.mock("@/models/minute-choch.model", fakeModel);
vi.mock("@/models/temp-minute-choch.model", fakeModel);

const readCandles = async (query) => {
  const response = await getCandles(
    new Request(`https://master.test/api/chart/candles${query}`)
  );
  const body = await response.json();
  return { status: response.status, ...body, times: body.candles?.map((c) => c.time) };
};

beforeEach(() => {
  MinuteCandle.docs = [0, 60, 120, 180, 240].map((time, index) => ({ index, time }));
  MinuteChoch.docs = [];
  TempMinuteChoch.docs = [];
});

it("reads history backwards in pages without gaps or repeats", async () => {
  expect(await readCandles("?limit=2")).toMatchObject({ times: [180, 240], hasMore: true });
  expect(await readCandles("?limit=2&before=180")).toMatchObject({ times: [60, 120], hasMore: true });
  expect(await readCandles("?limit=2&before=60")).toMatchObject({ times: [0], hasMore: false });
});

it("reads the candles after a time, oldest first", async () => {
  expect(await readCandles("?limit=1&after=120")).toMatchObject({ times: [180], hasMore: true });
  expect(await readCandles("?after=240")).toMatchObject({ times: [], hasMore: false });
});

it("refuses invalid paging values", async () => {
  for (const query of ["?limit=0", "?limit=5001", "?limit=x", "?before=", "?after=1.5"]) {
    expect((await readCandles(query)).status).toBe(400);
  }
});

it("returns confirmed CHOCHs and only the temporary ones that have candles", async () => {
  const candle = (index) => ({ index, time: index * 60, high: 1 });
  MinuteChoch.docs = [
    { index: 5, type: "bearish", base: candle(1), break: candle(3), min: candle(2), bearishCh: candle(5) },
    { index: 9, type: "bullish", base: null, break: null, min: candle(7), bearishCh: candle(5), bullishCh: candle(9) },
  ];
  TempMinuteChoch.docs = [
    { name: "secondary", type: "", base: null },
    { name: "primary", type: "bearish", base: candle(10) },
  ];

  const { chochs, temporary } = await (await getChochs(new Request("https://master.test/api/chart/chochs"))).json();

  expect(chochs.map(({ id, special }) => [id, special])).toEqual([
    ["9:bullish", true],
    ["5:bearish", false],
  ]);
  expect(chochs[1].candles.bearishCh).toEqual({ index: 5, time: 300 });
  expect(temporary).toMatchObject([
    { id: "primary", temporary: true, special: false, candles: { base: { index: 10, time: 600 } } },
  ]);
});

it("reads only the requested timeframe", async () => {
  FifteenMinuteCandle.docs = [{ index: 0, time: 900 }];
  QuarterChoch.docs = [{ index: 3, type: "bullish" }];
  const structures = async (query) =>
    (await getChochs(new Request(`https://master.test/api/chart/chochs${query}`))).json();

  expect((await readCandles("?timeframe=quarter")).times).toEqual([900]);
  expect((await structures("?timeframe=quarter")).chochs).toHaveLength(1);
  expect((await structures("")).chochs).toHaveLength(0);
  expect((await readCandles("?timeframe=hour")).status).toBe(400);
  expect((await structures("?timeframe=hour")).success).toBe(false);
});
