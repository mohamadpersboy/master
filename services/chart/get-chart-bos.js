import Bos from "@/models/bos.model";
import BosState from "@/models/bos-state.model";

const pointOf = ({ index, time }) => ({ index, time });

/** The candle a level's price comes from: the last wick that moved it, if any. */
function toLevel(type, { open, update, standard }) {
  const candle = update ?? open;

  return {
    type,
    standard,
    price: type === "bearish" ? candle.low : candle.high,
    from: pointOf(candle),
  };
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
      candles: { open: pointOf(bos.open), close: pointOf(bos.close) },
    })),
    levels: ["bearish", "bullish"]
      .filter((type) => state?.[type])
      .map((type) => toLevel(type, state[type])),
  };
}
