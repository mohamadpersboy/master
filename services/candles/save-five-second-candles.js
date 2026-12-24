import FiveSecondCandle from "@/models/five-second-candle.model";

/**
 * Replace the stored five-second candles with those of the latest closed
 * minute. New candles are written before old ones are removed, so a reader
 * never sees the new minute missing because of the cleanup.
 */
export default async function saveFiveSecondCandles(candles) {
  await FiveSecondCandle.bulkWrite([
    ...candles.map((candle) => ({
      replaceOne: {
        filter: { time: candle.time },
        replacement: candle,
        upsert: true,
      },
    })),
    {
      deleteMany: {
        filter: { time: { $nin: candles.map((candle) => candle.time) } },
      },
    },
  ]);
}
