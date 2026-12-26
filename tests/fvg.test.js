import { describe, expect, it } from "vitest";

import { detectBos } from "@/services/bos/bos-detector";
import findLastUnusedFvg from "@/services/fvg/find-fvg";

describe.each(["bullish", "bearish"])("%s FVG", (type) => {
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
  const gap = (index, low, high) => ({
    index,
    time: index * 60,
    low: flip(bullish ? low : high),
    high: flip(bullish ? high : low),
  });
  const find = (rows, first = 0, last = rows.length - 1) =>
    findLastUnusedFvg(type, toCandles(rows), first, last);

  // The gap is between 11 and 14.
  const GAP = [
    [9, 11, 8, 10],
    [10, 16, 10, 15],
    [15, 18, 14, 17],
  ];

  it("is the gap between the first and the third candle", () => {
    expect(find(GAP)).toEqual(gap(1, 11, 14));
  });

  it("needs a real gap and a middle candle in its direction", () => {
    expect(find([GAP[0], GAP[1], [15, 18, 11, 17]])).toBeNull();
    expect(find([GAP[0], [15, 16, 10, 10], GAP[2]])).toBeNull();
    expect(find(GAP.slice(0, 2))).toBeNull();
  });

  it("is used once a later candle goes into it, not by a touch", () => {
    expect(find([...GAP, [17, 18, 14, 16]])).toEqual(gap(1, 11, 14));
    expect(find([...GAP, [17, 18, 13.9, 16]])).toBeNull();
    expect(find([...GAP, [17, 18, 13.9, 16], [16, 19, 15, 18]])).toBeNull();
  });

  it("is the last one that is not used", () => {
    // The second gap is between 18 and 21.
    const both = [...GAP, [17, 23, 16, 22], [22, 25, 21, 24]];

    expect(find(both)).toEqual(gap(3, 18, 21));
    // Into the second gap only: the first one is left.
    expect(find([...both, [24, 24, 20, 22]])).toEqual(gap(1, 11, 14));
  });

  it("does not look outside the range", () => {
    const rows = [...GAP, [17, 18, 5, 16]];

    expect(find(rows, 0, 2)).toEqual(gap(1, 11, 14));
    expect(find(rows, 1, 3)).toBeNull();
  });

  it("belongs to the BOS, from the candle before its level to its close", () => {
    const candles = toCandles([
      [9, 11, 8, 10],
      [10, 20, 10, 15], // the level: 20
      [15, 18, 14, 17], // a gap from the candle before the level
      [17, 18, 15, 17],
      [17, 22, 16, 21], // BOS
      [21, 22, 5, 6], // after the BOS
    ]);
    const level = { open: candles[1], update: null, standard: true };
    const { bos } = detectBos({
      candles,
      fromIndex: 1,
      chochs: [],
      quarterChochs: [],
      state: { [type]: level },
    });

    expect(bos[0]).toMatchObject({ type, index: 4, fvg: gap(1, 11, 14) });
  });
});
