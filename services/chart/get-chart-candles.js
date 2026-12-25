import MinuteCandle from "@/models/minute-candle.model";

/**
 * Read one page of M1 candles, oldest first: the latest ones, those before a
 * time (scrolling back), or those after a time (following an update).
 */
export default async function getChartCandles({ before, after, limit }) {
  const forward = after !== undefined;
  const time = {
    ...(before !== undefined && { $lt: before }),
    ...(forward && { $gt: after }),
  };

  // One extra candle tells whether there are more, without a second query.
  const found = await MinuteCandle.find(
    Object.keys(time).length > 0 ? { time } : {}
  )
    .sort({ time: forward ? 1 : -1 })
    .limit(limit + 1)
    .select({ _id: 0, index: 1, open: 1, high: 1, low: 1, close: 1, time: 1 })
    .lean();

  const candles = found.slice(0, limit);

  return {
    candles: forward ? candles : candles.reverse(),
    hasMore: found.length > limit,
  };
}
