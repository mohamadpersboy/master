import Bos from "@/models/bos.model";
import BosState from "@/models/bos-state.model";

const PRICES = { bearish: "low", bullish: "high" };
const OPPOSITE_PRICES = { bearish: "high", bullish: "low" };

const pointOf = (candle, price) => ({
  index: candle.index,
  time: candle.time,
  price: candle[price],
});

/** The candle a level's price comes from: the last wick that moved it, if any. */
function toLevel(type, { open, update, standard }) {
  const from = pointOf(update ?? open, PRICES[type]);

  return { type, standard, price: from.price, from };
}

/** Every BOS, newest first, and the levels whose break would be the next one. */
export default async function getChartBos() {
  const [found, state] = await Promise.all([
    Bos.find({}).sort({ index: -1 }).lean(),
    BosState.findOne().lean(),
  ]);

  return {
    bos: found.map((bos) => ({
      ...toLevel(bos.type, bos),
      id: `bos:${bos.index}:${bos.type}`,
      index: bos.index,
      return: bos.return,
      isMatched: bos.isMatched,
      percents50: bos.percents50 ?? null,
      candles: {
        ...(bos.start && {
          start: pointOf(bos.start, OPPOSITE_PRICES[bos.type]),
        }),
        open: pointOf(bos.open, PRICES[bos.type]),
        ...(bos.update && { update: pointOf(bos.update, PRICES[bos.type]) }),
        close: pointOf(bos.close, "close"),
        min: pointOf(bos.min, "low"),
        max: pointOf(bos.max, "high"),
        ...(bos.fvg && { fvg: bos.fvg }),
        ...(bos.ob && { ob: bos.ob }),
      },
    })),
    levels: ["bearish", "bullish"]
      .filter((type) => state?.[type])
      .map((type) => toLevel(type, state[type])),
  };
}
