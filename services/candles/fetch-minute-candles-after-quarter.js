import farazConfig from "@/lib/faraz";
import connectDB from "@/lib/mongodb";
import MinuteCandle from "@/models/minute-candle.model";

// Process-local cache for the latest M15 candle and its following M1 candles.
// The source of truth for M1 candles is MongoDB; this cache is only a snapshot.
const temporaryCandlesBySymbol = new Map();

const FIFTEEN_MINUTES_SECONDS = 15 * 60;
const ONE_MINUTE_SECONDS = 60;

/**
 * Read the completed M1 candles after the supplied M15 candle from MongoDB.
 *
 * The M15 candle's time is treated as the start of its 15-minute interval.
 * Only completed M1 candles are returned. For example, at 22:xx with an
 * M15 candle starting at 15:00, the query returns M1 candles with start
 * times 15:00 through 21:00 (7 completed candles).
 *
 * At a new quarter-hour boundary (e.g. 30:00 with an M15 candle starting
 * at 30:00), elapsedMinutes is zero and no M1 candle is queried or fetched.
 *
 * @param {Object} options
 * @param {Object} options.quarterCandle Latest M15 candle (Unix seconds).
 * @param {string} [options.symbol] Symbol used as the in-memory cache key.
 * @param {number} [options.now] Current Unix timestamp in seconds.
 * @returns {Promise<{quarterCandle: Object, minuteCandles: Array, elapsedMinutes: number, quarterStart: number}>}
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

  // Number of fully elapsed one-minute intervals since the M15 candle began.
  // This naturally returns 0 at the exact start of a new M15 interval.
  const elapsedMinutes = Math.min(
    15,
    Math.max(0, Math.floor((now - quarterStart) / ONE_MINUTE_SECONDS))
  );

  const cacheKey = symbol || farazConfig.symbol;
  if (!cacheKey) {
    throw new Error("FARAZ_SYMBOL is not configured.");
  }

  if (elapsedMinutes === 0) {
    const result = {
      quarterCandle,
      minuteCandles: [],
      elapsedMinutes,
      quarterStart,
    };
    temporaryCandlesBySymbol.set(cacheKey, result);
    return result;
  }

  // M1 candles are already persisted by the regular minute-candle pipeline.
  // Read only completed candles belonging to this M15 interval; do not call
  // Faraz again and do not write temporary data to MongoDB.
  await connectDB();

  const completedUntil = quarterStart + elapsedMinutes * ONE_MINUTE_SECONDS;
  const minuteCandles = await MinuteCandle.find({
    time: {
      $gte: quarterStart,
      $lt: completedUntil,
    },
  })
    .sort({ time: 1 })
    .lean();

  const result = {
    quarterCandle,
    minuteCandles,
    elapsedMinutes,
    quarterStart,
  };

  temporaryCandlesBySymbol.set(cacheKey, result);
  return result;
}

/**
 * Read the latest process-local snapshot without querying MongoDB.
 */
export function getCachedMinuteCandlesAfterQuarter(symbol = farazConfig.symbol) {
  return temporaryCandlesBySymbol.get(symbol) ?? null;
}
