import axios from "axios";

import farazConfig from "@/lib/faraz";
import { transformCandles } from "@/utils/candle-time";

const VALID_RESOLUTIONS = new Set(["5s", "1", "15"]);

/**
 * Fetch candles from Faraz using either a time range or a candle count.
 *
 * Range mode: provide `from` (and optionally `to`). The API may ignore
 * `to` and return newer candles, so the response is filtered locally.
 * Count mode: provide `countback`; `from` is deliberately set close to now
 * because this API combines countback and historical from in a non-obvious way.
 */
export default async function fetchCandles({
  resolution,
  symbol = farazConfig.symbol,
  from,
  to,
  countback = 0,
  lastIndex = 0,
} = {}) {
  if (!VALID_RESOLUTIONS.has(String(resolution))) {
    throw new TypeError('resolution must be one of "5s", "1", or "15".');
  }

  const now = Math.floor(Date.now() / 1000);
  const isCountMode = Number.isInteger(countback) && countback > 0;

  if (!isCountMode && (!Number.isFinite(from) || from < 0)) {
    throw new TypeError("Provide a valid from timestamp or a positive countback.");
  }

  if (!Number.isInteger(countback) || countback < 0) {
    throw new TypeError("countback must be a non-negative integer.");
  }

  const requestFrom = isCountMode ? now - 1 : Math.floor(from);
  const requestTo = Number.isFinite(to) ? Math.floor(to) : now;
  const requestCountback = isCountMode ? countback : 0;

  const params = new URLSearchParams({
    symbolName: symbol,
    resolution: String(resolution),
    from: String(requestFrom),
    to: String(requestTo),
    countback: String(requestCountback),
    firstDataRequest: "true",
    latest: "true",
    adjustType: "2",
    json: "true",
  });

  const response = await axios.get(`${farazConfig.url}?${params.toString()}`, {
    headers: farazConfig.headers,
    withCredentials: true,
  });

  const candles = transformCandles(response.data?.result, lastIndex);

  if (!Array.isArray(candles)) {
    return [];
  }

  // Faraz can return candles newer than the requested end timestamp because
  // its API treats "to" as now. Keep only the actual requested time window.
  const filteredCandles = isCountMode
    ? candles
    : candles.filter(
        (candle) => candle.time >= requestFrom && candle.time <= requestTo
      );

  // Normalize response order so callers always receive oldest -> newest.
  filteredCandles.sort((a, b) => a.time - b.time);

  return isCountMode
    ? filteredCandles.slice(-countback)
    : filteredCandles;
}
