import fetchCandles from "@/services/candles/fetch-candles";

export default function fetchMinuteCandles(options = {}) {
  return fetchCandles({ ...options, resolution: "1" });
}
