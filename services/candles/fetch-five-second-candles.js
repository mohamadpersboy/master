import fetchCandles from "@/services/candles/fetch-candles";
import { selectMinuteFiveSecondCandles } from "@/utils/candle-time";

export default function fetchFiveSecondCandles(options = {}) {
  return fetchCandles({ ...options, resolution: "5s" });
}

/**
 * Fetch the (at most 12) five-second candles that compose one closed minute.
 * Faraz returns everything from "from" until now, so a late request also
 * contains candles of the following minutes; those are dropped by time.
 */
export async function fetchClosedMinuteFiveSecondCandles(minuteTime) {
  const candles = await fetchFiveSecondCandles({ from: minuteTime });

  return selectMinuteFiveSecondCandles(candles, minuteTime);
}
