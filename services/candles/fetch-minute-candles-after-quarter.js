import farazConfig from "@/lib/faraz";
import connectDB from "@/lib/mongodb";
import MinuteCandle from "@/models/minute-candle.model";

// Process-local snapshot cache. MongoDB remains the source of truth for M1 data.
const temporaryCandlesBySymbol = new Map();

const FIFTEEN_MINUTES_SECONDS = 15 * 60;
const ONE_MINUTE_SECONDS = 60;

/**
 * Read fully completed M1 candles strictly after the supplied completed M15
 * candle. The M15 timestamp is the beginning of its 15-minute interval.
 *
 * Example: if the latest completed M15 starts at 10:15, its interval ends at
 * 10:30. At 10:37:40 this returns M1 candles starting 10:30 through 10:36.
 * No Faraz request is made; the M1 records are read from MongoDB.
 */
export default async function fetchMinuteCandlesAfterQuarter({
  quarterCandle,
  symbol = farazConfig.symbol,
  now = Math.floor(Date.now() / 1000),
} = {}) {
  if (!quarterCandle || !Number.isFinite(quarterCandle.time)) {
    throw new TypeError("A quarterCandle with a valid Unix time is required.");
  }

  if (!Number.isFinite(now)) {
    throw new TypeError("now must be a valid Unix timestamp in seconds.");
  }

  const quarterStart =
    Math.floor(quarterCandle.time / FIFTEEN_MINUTES_SECONDS) *
    FIFTEEN_MINUTES_SECONDS;
  const quarterEnd = quarterStart + FIFTEEN_MINUTES_SECONDS;
  const completedMinuteBoundary =
    Math.floor(now / ONE_MINUTE_SECONDS) * ONE_MINUTE_SECONDS;

  const elapsedMinutes = Math.max(
    0,
    Math.floor((completedMinuteBoundary - quarterEnd) / ONE_MINUTE_SECONDS)
  );

  const cacheKey = symbol || farazConfig.symbol;
  if (!cacheKey) {
    throw new Error("FARAZ_SYMBOL is not configured.");
  }

  await connectDB();

  const minuteCandles =
    elapsedMinutes === 0
      ? []
      : await MinuteCandle.find({
          time: {
            $gte: quarterEnd,
            $lt: completedMinuteBoundary,
          },
        })
          .sort({ time: 1 })
          .lean();

  const result = {
    quarterCandle,
    minuteCandles,
    elapsedMinutes,
    quarterStart,
    quarterEnd,
    completedMinuteBoundary,
  };

  temporaryCandlesBySymbol.set(cacheKey, result);
  return result;
}

export function getCachedMinuteCandlesAfterQuarter(
  symbol = farazConfig.symbol
) {
  return temporaryCandlesBySymbol.get(symbol || "default") ?? null;
}


export function clearCachedMinuteCandlesAfterQuarter() {
  temporaryCandlesBySymbol.clear();
}
