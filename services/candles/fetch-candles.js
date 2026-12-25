import axios from "axios";

import farazConfig from "@/lib/faraz";
import { transformCandles } from "@/utils/candle-time";

const VALID_RESOLUTIONS = new Set(["5s", "1", "15"]);

/**
 * Fetch Faraz candles by time range or by count.
 * Range mode uses countback=0 and filters locally to [from, to], because
 * Faraz may ignore "to" and return newer candles through the current time.
 * Count mode uses from=now-1 with a positive countback; historical from values
 * are never combined with countback.
 */
export default async function fetchCandles({
  resolution,
  symbol = farazConfig.symbol,
  from,
  to,
  countback = 0,
  lastIndex = null,
} = {}) {
  const normalizedResolution = String(resolution);

  if (!VALID_RESOLUTIONS.has(normalizedResolution)) {
    throw new TypeError('resolution must be one of "5s", "1", or "15".');
  }
  if (!Number.isInteger(countback) || countback < 0) {
    throw new TypeError("countback must be a non-negative integer.");
  }

  const now = Math.floor(Date.now() / 1000);
  const countMode = countback > 0;

  if (!countMode && (!Number.isFinite(from) || from < 0)) {
    throw new TypeError("Range mode requires a valid from timestamp.");
  }
  if (!symbol) throw new Error("FARAZ_SYMBOL is not configured.");
  if (!farazConfig.url) throw new Error("FARAZ_URL is not configured.");

  const rangeFrom = countMode ? now - 1 : Math.floor(from);
  const rangeTo = Number.isFinite(to) ? Math.floor(to) : now;

  if (!countMode && rangeTo < rangeFrom) {
    throw new RangeError("to must be greater than or equal to from.");
  }

  const params = new URLSearchParams({
    symbolName: symbol,
    resolution: normalizedResolution,
    from: String(rangeFrom),
    to: String(countMode ? now : rangeTo),
    countback: String(countMode ? countback : 0),
    firstDataRequest: "true",
    latest: "true",
    adjustType: "2",
    json: "true",
  });

  const response = await axios
    .get(`${farazConfig.url}?${params.toString()}`, {
      headers: farazConfig.headers,
      withCredentials: true,
    })
    .catch((error) => {
      // Not rethrown as is: an Axios error holds the session cookies, which
      // would end up in the server logs.
      throw new Error(
        `Faraz: ${error.response?.data?.message || error.message}`
      );
    });

  const candles = transformCandles(response.data?.result, lastIndex);
  const orderedCandles = [...candles].sort((a, b) => a.time - b.time);

  if (countMode) return orderedCandles.slice(-countback);

  return orderedCandles.filter(
    (candle) => candle.time >= rangeFrom && candle.time <= rangeTo
  );
}
