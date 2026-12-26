import { formatTehranTime } from "@/utils/tehran-time";

const priceOf = (key) => (bos) => bos.candles[key]?.price ?? null;
const zonePriceOf = (key, side) => (bos) => bos.candles[key]?.[side] ?? null;
const timeOf = (key) => (bos) => bos.candles[key]?.time ?? null;

/**
 * The columns of the BOS table. "value" is shown and sorted by; candle columns
 * show the candle under "candle" and sort by its time.
 */
export const BOS_COLUMNS = [
  { key: "index", label: "شماره", value: (bos) => bos.index },
  { key: "type", label: "جهت", value: (bos) => bos.type },
  { key: "price", label: "سطح", value: (bos) => bos.price },
  { key: "start", label: "Start", candle: "start", value: timeOf("start") },
  { key: "open", label: "Open", candle: "open", value: timeOf("open") },
  { key: "update", label: "Update", candle: "update", value: timeOf("update") },
  { key: "close", label: "Close", candle: "close", value: timeOf("close") },
  { key: "min", label: "Min", value: priceOf("min") },
  { key: "max", label: "Max", value: priceOf("max") },
  { key: "percents50", label: "۵۰٪", value: (bos) => bos.percents50 },
  { key: "fvg", label: "FVG", candle: "fvg", value: timeOf("fvg") },
  { key: "fvgHigh", label: "FVG بالا", value: zonePriceOf("fvg", "high") },
  { key: "fvgLow", label: "FVG پایین", value: zonePriceOf("fvg", "low") },
  { key: "ob", label: "OB", candle: "ob", value: timeOf("ob") },
  { key: "obHigh", label: "OB بالا", value: zonePriceOf("ob", "high") },
  { key: "obLow", label: "OB پایین", value: zonePriceOf("ob", "low") },
  { key: "standard", label: "Standard", value: (bos) => bos.standard },
  { key: "return", label: "Return", value: (bos) => bos.return },
  { key: "isMatched", label: "هم‌جهت ۱۵د", value: (bos) => bos.isMatched },
];

/** Prices as stored, without the noise of adding and halving decimals. */
export function formatPrice(price) {
  return price === null ? "—" : String(Number(price.toFixed(6)));
}

/** Persian and Arabic digits, as phone keyboards type them, to 0-9. */
function toLatinDigits(text) {
  return text.replace(/[۰-۹٠-٩]/g, (digit) =>
    String(digit.charCodeAt(0) & 0xf)
  );
}

function searchText(bos) {
  const candles = Object.values(bos.candles).flatMap(
    ({ index, time, price, high, low }) => [
      `#${index}`,
      formatTehranTime(time),
      // FVGs and OBs have two prices.
      ...(price === undefined ? [high, low] : [price]).map(formatPrice),
    ]
  );

  return [
    `#${bos.index}`,
    bos.type === "bullish" ? "صعودی bullish" : "نزولی bearish",
    formatPrice(bos.price),
    formatPrice(bos.percents50),
    bos.standard && "standard",
    bos.return && "return",
    bos.isMatched && "هم‌جهت",
    bos.candles.fvg && "FVG",
    bos.candles.ob && "OB",
    ...candles,
  ]
    .filter(Boolean)
    .join(" ");
}

/**
 * Every word of the query must appear somewhere in the row; "#12" means exactly
 * candle 12. filters holds the wanted value of a column, for some columns.
 */
export function filterBos(rows, { query = "", filters = {} }) {
  const words = toLatinDigits(query).toLowerCase().split(/\s+/).filter(Boolean);
  const wanted = Object.entries(filters);

  return rows.filter((bos) => {
    if (wanted.some(([key, value]) => bos[key] !== value)) return false;
    if (words.length === 0) return true;

    const text = searchText(bos).toLowerCase();
    const parts = text.split(" ");
    return words.every((word) =>
      word.startsWith("#") ? parts.includes(word) : text.includes(word)
    );
  });
}

/** Rows without a value stay last in both directions. */
export function sortBos(rows, { key, descending }) {
  const { value } = BOS_COLUMNS.find((column) => column.key === key);
  const direction = descending ? -1 : 1;

  return [...rows].sort((a, b) => {
    const [x, y] = [value(a), value(b)];
    if (x === y) return b.index - a.index;
    if (x === null) return 1;
    if (y === null) return -1;
    return x > y ? direction : -direction;
  });
}
