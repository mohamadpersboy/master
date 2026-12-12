import fetchCandles from "@/services/candles/fetch-candles";

export default function fetchFiveSecondCandles(options = {}) {
  return fetchCandles({ ...options, resolution: "5s" });
}
