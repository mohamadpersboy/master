import { describe, expect, it } from "vitest";

import { detectBos } from "@/services/bos/bos-detector";
import findLastUnusedOb from "@/services/ob/find-ob";

describe.each(["bullish", "bearish"])("%s OB", (type) => {
  // Prices are written for the bullish flow; bearish is the mirror image.
  const bullish = type === "bullish";
  const flip = (price) => (bullish ? price : 200 - price);
  const toCandles = (rows) =>
    rows.map(([open, high, low, close], index) => ({
      index,
      time: index * 60,
      open: flip(open),
      high: flip(bullish ? high : low),
      low: flip(bullish ? low : high),
      close: flip(close),
    }));
  const zone = (index, low, high) => ({
    index,
    time: index * 60,
    low: flip(bullish ? low : high),
    high: flip(bullish ? high : low),
  });
  const find = (rows, first = 0, last = rows.length - 1) =>
    findLastUnusedOb(type, toCandles(rows), first, last);

  // Open 14, high 15, low 10.
  const BASE = [14, 15, 10, 11];
  // Closes above 15; the next candle leaves a gap from 15 to 17.
  const BREAK = [11, 18, 11, 17];
  const AFTER = [18, 22, 17, 21];

  it("is the whole Base when the first FVG begins at it", () => {
    expect(find([BASE, BREAK, AFTER])).toEqual(zone(0, 10, 15));
  });

  it("is open to low when the FVG lies away from the Base", () => {
    const rows = [BASE, BREAK, [17, 19, 15, 18], [18, 24, 18, 23], [23, 26, 21, 25]];
    // The only gap is between 19 and 21, above the Base's high.
    expect(find(rows)).toEqual(zone(0, 10, 14));
  });

  it("is open to low when no FVG follows", () => {
    expect(find([BASE, BREAK])).toEqual(zone(0, 10, 14));
    expect(find([BASE, BREAK, [17, 19, 15, 18]])).toEqual(zone(0, 10, 14));
  });

  it("moves the price to break by a wick, and is open to low then", () => {
    const wick = [11, 16, 11, 14];

    // Closes above the Base, but not above the wick.
    expect(find([BASE, wick, [14, 15.9, 13, 15.5]])).toBeNull();
    expect(find([BASE, wick, [14, 19, 14, 18], [18, 22, 17, 21]])).toEqual(
      zone(0, 10, 14)
    );
  });

  it("takes the lowest falling candle as the Base", () => {
    const rising = [8, 9, 5, 9];

    expect(find([[20, 21, 12, 13], BASE, BREAK, AFTER])).toEqual(zone(1, 10, 15));
    expect(find([rising, BASE, BREAK, AFTER])).toEqual(zone(1, 10, 15));
    // The oldest of equal ones.
    expect(find([BASE, BASE, BREAK, AFTER])).toEqual(zone(0, 10, 15));
  });

  it("is used once a candle after the Break goes into it, not by a touch", () => {
    const rows = [BASE, BREAK, AFTER];

    expect(find([...rows, [21, 22, 15, 20]])).toEqual(zone(0, 10, 15));
    expect(find([...rows, [20, 22, 14.9, 21]])).toBeNull();
  });

  it("is the last one that is not used", () => {
    // A second Base with a Break and no gap: open 21, low 18.
    const second = [[21, 22, 18, 19], [19, 24, 19, 23]];
    const both = [BASE, BREAK, AFTER, ...second];

    expect(find(both)).toEqual(zone(3, 18, 21));
    // Into the second one only: the first one is left.
    expect(find([...both, [23, 24, 20, 23]])).toEqual(zone(0, 10, 15));
    // The second one is not broken yet.
    expect(find(both.slice(0, 4))).toEqual(zone(0, 10, 15));
  });

  it("does not look outside the range", () => {
    const rows = [BASE, BREAK, AFTER, [20, 22, 5, 21]];

    expect(find(rows, 0, 2)).toEqual(zone(0, 10, 15));
    expect(find(rows, 1, 3)).toBeNull();
  });

  it("belongs to the BOS, from the candle before its level to its close", () => {
    const candles = toCandles([
      BASE,
      [11, 20, 11, 19], // the level: 20
      [19, 19.5, 17, 19],
      [19, 23, 18, 22], // BOS
      [22, 22, 5, 6], // after the BOS
    ]);
    const { bos } = detectBos({
      candles,
      fromIndex: 1,
      chochs: [],
      quarterChochs: [],
      state: { [type]: { open: candles[1], update: null, standard: true } },
    });

    expect(bos[0]).toMatchObject({ type, index: 3, ob: zone(0, 10, 15) });
  });
});
