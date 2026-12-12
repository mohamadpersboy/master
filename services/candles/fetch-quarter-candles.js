import fetchCandles from "@/services/candles/fetch-candles";

export default function fetchQuarterCandles(options = {}) {
  return fetchCandles({ ...options, resolution: "15" });
}
