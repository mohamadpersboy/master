/**
 * The FVG whose middle candle is at a position, or null: the gap that three
 * candles leave between the wicks of the first and the third, while the middle
 * one closes in the direction of the move.
 */
export function getFvgAt(type, candles, position) {
  const before = candles[position - 1];
  const middle = candles[position];
  const after = candles[position + 1];
  const isGap =
    type === "bullish"
      ? middle.close > middle.open && before.high < after.low
      : middle.close < middle.open && before.low > after.high;

  if (!isGap) return null;

  return {
    index: middle.index,
    time: middle.time,
    high: type === "bullish" ? after.low : before.low,
    low: type === "bullish" ? before.high : after.high,
  };
}

/**
 * The last unused FVG among the candles from position "first" to "last", or
 * null. It is used once a later candle of the range goes beyond the third
 * candle's wick, into the gap; an exact touch does not count.
 */
export default function findLastUnusedFvg(type, candles, first, last) {
  const bullish = type === "bullish";
  // The deepest that price came back after the third candle.
  let deepest = null;

  for (let i = last - 1; i > first; i -= 1) {
    const edge = bullish ? candles[i + 1].low : candles[i + 1].high;
    const used =
      deepest !== null && (bullish ? deepest < edge : deepest > edge);
    const fvg = used ? null : getFvgAt(type, candles, i);

    if (fvg) return fvg;

    if (deepest === null || (bullish ? edge < deepest : edge > deepest)) {
      deepest = edge;
    }
  }

  return null;
}
