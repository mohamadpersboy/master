import Config from "@/models/config.model";
import MinuteCandle from "@/models/minute-candle.model";
import MinuteChoch from "@/models/minute-choch.model";
import { detectChoChs } from "@/services/chochs/minute-choch.service";
import resetMinuteChochs from "@/services/chochs/reset-minute-chochs.service";

/**
 * Detect and save the CHOCHs of every M1 candle after the last checked one.
 */
export default async function updateMinuteChochs() {
  let config = await Config.findOne();

  if (!config) {
    config = await Config.create({});
  }

  const fromIndex = config.lastMinuteChochCheckIndex ?? 0;

  // Leftovers of an interrupted first run must not leak into a fresh start.
  if (fromIndex === 0) {
    await resetMinuteChochs();
  }

  const detectedChoChs = await detectChoChs(fromIndex);

  const uniqueChoChs = [];
  const detectedKeys = new Set();

  for (const choch of detectedChoChs) {
    const key = `${choch.index}:${choch.type}`;

    if (detectedKeys.has(key)) {
      continue;
    }

    detectedKeys.add(key);
    uniqueChoChs.push(choch);
  }

  let inserted = 0;
  let insertedChoChs = [];

  if (uniqueChoChs.length > 0) {
    const operations = uniqueChoChs.map((choch) => ({
      updateOne: {
        filter: { index: choch.index, type: choch.type },
        update: { $setOnInsert: choch },
        upsert: true,
      },
    }));

    const result = await MinuteChoch.bulkWrite(operations, {
      ordered: false,
    });

    inserted = result.upsertedCount;

    const insertedIds = Object.values(result.upsertedIds || {});
    insertedChoChs =
      insertedIds.length > 0
        ? await MinuteChoch.find({ _id: { $in: insertedIds } }).lean()
        : [];
  }

  // Advance the checkpoint to the last candle processed, even when no
  // CHOCH was detected. Otherwise the same candles would be scanned again.
  const lastProcessedCandle = await MinuteCandle.findOne({
    index: { $gt: fromIndex },
  })
    .sort({ index: -1 })
    .select({ index: 1 })
    .lean();

  if (lastProcessedCandle) {
    config.lastMinuteChochCheckIndex = lastProcessedCandle.index;
    await config.save();
  }

  return {
    fromIndex,
    lastCheckedIndex: config.lastMinuteChochCheckIndex,
    detected: detectedChoChs.length,
    inserted,
    data: insertedChoChs,
  };
}
