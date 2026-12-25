import { expect, it } from "vitest";

import { filterBos, sortBos } from "@/utils/bos-table";
import { BOS_CANDLE_ROLES, collectKeyCandles, describeRoles } from "@/utils/key-candles";

const at = (index, price) => ({ index, time: 1_766_600_100 + index * 60, price });
const bos = (index, overrides) => ({
  id: `bos:${index}`,
  index,
  type: "bearish",
  price: 1.1731,
  percents50: null,
  standard: false,
  return: false,
  isMatched: false,
  candles: { open: at(index - 9, 1.1731), close: at(index, 1.173), min: at(index - 9, 1.1731), max: at(index - 5, 1.1745) },
  ...overrides,
});
const ROWS = [
  bos(120, { standard: true, percents50: 1.17345 }),
  bos(1205, { type: "bullish", isMatched: true, percents50: 1.17111 }),
  bos(300, { standard: true, return: true }),
];
const find = (options) => filterBos(ROWS, options).map(({ index }) => index);

it("searches every column, with any digits", () => {
  expect(find({ query: "" })).toEqual([120, 1205, 300]);
  expect(find({ query: "120" })).toEqual([120, 1205]);
  expect(find({ query: "#120" })).toEqual([120]);
  expect(find({ query: "۱.۱۷۳۴۵" })).toEqual([120]);
  expect(find({ query: "صعودی" })).toEqual([1205]);
  expect(find({ query: "Standard return" })).toEqual([300]);
  // 2025-12-24 18:15 UTC and 300 minutes, in Tehran time.
  expect(find({ query: "2025-12-25 02:45" })).toEqual([300]);
  expect(find({ query: "nothing" })).toEqual([]);
});

it("filters by column values, false included", () => {
  expect(find({ filters: { standard: true, return: false } })).toEqual([120]);
  expect(find({ filters: { standard: false }, query: "1205" })).toEqual([1205]);
});

it("sorts both ways and keeps empty values last", () => {
  const sorted = (descending) =>
    sortBos(ROWS, { key: "percents50", descending }).map(({ index }) => index);

  expect(sorted(true)).toEqual([120, 1205, 300]);
  expect(sorted(false)).toEqual([1205, 120, 300]);
});

it("names the candles of a BOS on the side of its level", () => {
  const keyCandles = collectKeyCandles([ROWS[0]], BOS_CANDLE_ROLES);
  const roles = keyCandles.get(at(111).time);

  expect(describeRoles(roles)).toBe("Open + Min");
  expect(roles[0].side).toBe("below");
  expect(keyCandles.get(at(115).time)[0]).toMatchObject({ key: "max", side: "above" });
});
