export function formatCandleTimeCompact(timeValue) {
  const timestamp =
    typeof timeValue === "number" && timeValue.toString().length === 10
      ? timeValue * 1000
      : timeValue;

  const date = new Date(timestamp);

  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  const h = String(date.getHours()).padStart(2, "0");
  const min = String(date.getMinutes()).padStart(2, "0");

  return `${y}-${m}-${d} ${h}:${min}`;
}

export function transformCandles(allCandles, lastIndex = null) {
  const keys = ["o", "h", "l", "c", "v", "t"];
  const length = allCandles?.t?.length;

  if (
    !Number.isInteger(length) ||
    !keys.every(
      (key) => Array.isArray(allCandles[key]) && allCandles[key].length === length
    )
  ) {
    return [];
  }

  const hasPreviousIndex =
    Number.isInteger(lastIndex) && lastIndex >= 0;

  return allCandles.t.map((timestamp, index) => ({
    index: hasPreviousIndex ? index + lastIndex + 1 : index,
    open: allCandles.o[index],
    high: allCandles.h[index],
    low: allCandles.l[index],
    close: allCandles.c[index],
    value: allCandles.v[index],
    time: timestamp,
    formattedTime: formatCandleTimeCompact(timestamp),
  }));
}

export function convertOneMinToFifteen(time) {
  return time - (time % 900);
}

/**
 * Keep only the five-second candles that belong to the minute starting at
 * minuteTime (candle times are opening times), ordered by time.
 */
export function selectMinuteFiveSecondCandles(candles, minuteTime) {
  return (Array.isArray(candles) ? candles : [])
    .filter(
      (candle) => candle.time >= minuteTime && candle.time < minuteTime + 60
    )
    .sort((a, b) => a.time - b.time);
}
