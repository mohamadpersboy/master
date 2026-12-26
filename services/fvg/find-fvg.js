/**
 * The last unused FVG among the candles from position "first" to "last", or
 * null. An FVG is the gap that three candles leave between the wicks of the
 * first and the third, while the middle one closes in the direction of the
 * move. It is used once a later candle of the range goes beyond the third
 * candle's wick, into the gap; an exact touch does not count.
 */
export default function findLastUnusedFvg(type, candles, first, last) {
  const bullish = type === "bullish";
  // The deepest that price came back after the third candle.
  let deepest = null;

  for (let i = last - 1; i > first; i -= 1) {
    const [before, middle, after] = [candles[i - 1], candles[i], candles[i + 1]];
    const edge = bullish ? after.low : after.high;
    const isGap = bullish
      ? middle.close > middle.open && before.high < after.low
      : middle.close < middle.open && before.low > after.high;
    const used =
      deepest !== null && (bullish ? deepest < edge : deepest > edge);

    if (isGap && !used) {
      return {
        index: middle.index,
        time: middle.time,
        high: bullish ? after.low : before.low,
        low: bullish ? before.high : after.high,
      };
    }

    if (deepest === null || (bullish ? edge < deepest : edge > deepest)) {
      deepest = edge;
    }
  }

  return null;
}
