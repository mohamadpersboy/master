import farazConfig from "@/lib/faraz";
import fetchMinuteCandles from "@/services/candles/fetch-minute-candles";

// Process-local cache: the current M15 candle and its following M1 candles
// are temporary runtime data and are intentionally not persisted to MongoDB.
const temporaryCandlesBySymbol = new Map();

const FIFTEEN_MINUTES_SECONDS = 15 * 60;
const ONE_MINUTE_SECONDS = 60;

/**
 * Fetch the elapsed M1 candles after a quarter-hour boundary.
 *
 * Example: when the current time is 22:xx and the active M15 candle starts
 * at 15:00, elapsedMinutes is 7 and the function requests 7 M1 candles.
 *
 * @param {Object} options
 * @param {Object} options.quarterCandle Latest M15 candle (time is Unix seconds).
 * @param {string} [options.symbol] Faraz symbol.
 * @param {number} [options.now] Current Unix timestamp in seconds (useful for tests).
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

  const elapsedMinutes = Math.min(
    15,
    Math.max(0, Math.floor((now - quarterStart) / ONE_MINUTE_SECONDS))
  );

  const cacheKey = symbol || farazConfig.symbol;
  if (!cacheKey) {
    throw new Error("FARAZ_SYMBOL is not configured.");
  }

  // At the exact beginning of a new quarter-hour there are no following
  // minute candles yet. Keep the M15 candle in memory and reset its M1 list.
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

  // Countback mode is intentional: fetchCandles uses from=now-1 whenever
  // countback is positive, avoiding a historical from + countback request.
  const fetchedCandles = await fetchMinuteCandles({
    symbol: cacheKey,
    countback: elapsedMinutes,
  });

  // Keep the temporary set unique and ordered, replacing the previous
  // snapshot for this symbol/quarter. Nothing is written to the database.
  const minuteCandles = [
    ...new Map(fetchedCandles.map((candle) => [candle.time, candle])).values(),
  ].sort((a, b) => a.time - b.time);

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
 * Read the latest process-local temporary snapshot without making an API call.
 */
export function getCachedMinuteCandlesAfterQuarter(symbol = farazConfig.symbol) {
  return temporaryCandlesBySymbol.get(symbol) ?? null;
}
