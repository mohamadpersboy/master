import farazConfig from "@/lib/faraz";
import connectDB from "@/lib/mongodb";
import Config from "@/models/config.model";
import MinuteCandle from "@/models/minute-candle.model";
import FifteenMinuteCandle from "@/models/fifteen-minute-candle.model";
import fetchMinuteCandles from "@/services/candles/fetch-minute-candles";
import fetchQuarterCandles from "@/services/candles/fetch-quarter-candles";
import fetchFiveSecondCandles from "@/services/candles/fetch-five-second-candles";
import fetchMinuteCandlesAfterQuarter from "@/services/candles/fetch-minute-candles-after-quarter";
import { setInitializedCandleSnapshot } from "@/services/candles/initialize-candles.service";

const ONE_MINUTE_SECONDS = 60;
const FIVE_SECONDS = 5;
const FIFTEEN_MINUTES_SECONDS = 15 * ONE_MINUTE_SECONDS;

function sortByTime(candles = []) {
  return [...candles].sort((a, b) => a.time - b.time);
}

function completedCandles(candles, duration, now, afterTime = -1) {
  const unique = new Map();

  for (const candle of Array.isArray(candles) ? candles : []) {
    if (
      Number.isFinite(candle.time) &&
      candle.time > afterTime &&
      candle.time + duration <= now
    ) {
      unique.set(candle.time, candle);
    }
  }

  return sortByTime([...unique.values()]);
}

async function insertMissingCandles(Model, candles) {
  if (candles.length === 0) return 0;

  const operations = candles.map((candle) => ({
    updateOne: {
      filter: { time: candle.time },
      update: { $setOnInsert: candle },
      upsert: true,
    },
  }));

  const result = await Model.bulkWrite(operations, { ordered: false });
  return result.upsertedCount ?? 0;
}

/**
 * Incrementally append completed M1/M15 candles and refresh all in-memory
 * datasets. Existing historical candles are not downloaded again.
 */
export async function updateCandles() {
  await connectDB();

  const now = Math.floor(Date.now() / 1000);
  const currentMinuteStart =
    Math.floor(now / ONE_MINUTE_SECONDS) * ONE_MINUTE_SECONDS;
  const completedFiveSecondBoundary =
    Math.floor(now / FIVE_SECONDS) * FIVE_SECONDS;

  const [latestMinute, latestQuarter] = await Promise.all([
    MinuteCandle.findOne({}).sort({ time: -1 }).lean(),
    FifteenMinuteCandle.findOne({}).sort({ time: -1 }).lean(),
  ]);

  if (!latestMinute || !latestQuarter) {
    return {
      success: false,
      requiresInitialization: true,
      message: "Candle history is empty. Run the initialize route first.",
    };
  }

  const [fetchedMinutes, fetchedQuarters, fetchedFiveSeconds] =
    await Promise.all([
      fetchMinuteCandles({
        from: latestMinute.time + ONE_MINUTE_SECONDS,
        to: now,
        lastIndex: latestMinute.index,
      }),
      fetchQuarterCandles({
        from: latestQuarter.time + FIFTEEN_MINUTES_SECONDS,
        to: now,
        lastIndex: latestQuarter.index,
      }),
      fetchFiveSecondCandles({
        from: currentMinuteStart,
        to: now,
      }),
    ]);

  const newMinutes = completedCandles(
    fetchedMinutes,
    ONE_MINUTE_SECONDS,
    now,
    latestMinute.time
  );
  const newQuarters = completedCandles(
    fetchedQuarters,
    FIFTEEN_MINUTES_SECONDS,
    now,
    latestQuarter.time
  );

  const [insertedMinutes, insertedQuarters] = await Promise.all([
    insertMissingCandles(MinuteCandle, newMinutes),
    insertMissingCandles(FifteenMinuteCandle, newQuarters),
  ]);

  const [latestSavedMinute, latestSavedQuarter] = await Promise.all([
    MinuteCandle.findOne({}).sort({ index: -1 }).lean(),
    FifteenMinuteCandle.findOne({}).sort({ index: -1 }).lean(),
  ]);

  let config = await Config.findOne();

  if (!config) {
    config = await Config.create({});
  }

  config.lastMinuteCandleIndex = latestSavedMinute?.index ?? 0;
  config.lastQuarterCandleIndex = latestSavedQuarter?.index ?? 0;
  await config.save();

  const fiveSecondCandles = sortByTime(
    (Array.isArray(fetchedFiveSeconds) ? fetchedFiveSeconds : []).filter(
      (candle) =>
        Number.isFinite(candle.time) &&
        candle.time >= currentMinuteStart &&
        candle.time < completedFiveSecondBoundary &&
        candle.time + FIVE_SECONDS <= now
    )
  ).slice(-12);

  const currentLatestQuarter =
    (await FifteenMinuteCandle.findOne({}).sort({ time: -1 }).lean()) ||
    latestQuarter;
  const quarterStart = currentLatestQuarter.time;
  const quarterEnd = quarterStart + FIFTEEN_MINUTES_SECONDS;

  const quarterCompositionMinuteCandles = await MinuteCandle.find({
    time: { $gte: quarterStart, $lt: quarterEnd },
  })
    .sort({ time: 1 })
    .lean();

  const elapsedMinuteSnapshot = await fetchMinuteCandlesAfterQuarter({
    quarterCandle: currentLatestQuarter,
    symbol: farazConfig.symbol,
    now,
  });

  const snapshot = {
    initializedAt: now,
    updatedAt: now,
    symbol: farazConfig.symbol,
    fiveSecondCandles,
    elapsedMinuteCandles: elapsedMinuteSnapshot.minuteCandles,
    quarterCompositionMinuteCandles,
    latestQuarterCandle: currentLatestQuarter,
  };

  setInitializedCandleSnapshot(snapshot);

  return {
    success: true,
    minute: {
      previousLatestTime: latestMinute.time,
      latestTime: newMinutes.at(-1)?.time ?? latestMinute.time,
      insertedCount: insertedMinutes,
      lastSavedIndex: config.lastMinuteCandleIndex,
    },
    quarter: {
      previousLatestTime: latestQuarter.time,
      latestTime: newQuarters.at(-1)?.time ?? latestQuarter.time,
      insertedCount: insertedQuarters,
      lastSavedIndex: config.lastQuarterCandleIndex,
    },
    temporary: {
      fiveSecond: { count: fiveSecondCandles.length, expectedMax: 12 },
      elapsedMinute: {
        count: elapsedMinuteSnapshot.minuteCandles.length,
        from: quarterEnd,
        to: currentMinuteStart,
      },
      quarterCompositionMinute: {
        count: quarterCompositionMinuteCandles.length,
        expected: 15,
        complete: quarterCompositionMinuteCandles.length === 15,
        quarterTime: quarterStart,
      },
    },
  };
}
