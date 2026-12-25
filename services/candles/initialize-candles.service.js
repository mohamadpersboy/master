import farazConfig from "@/lib/faraz";
import connectDB from "@/lib/mongodb";
import Config from "@/models/config.model";
import MinuteCandle from "@/models/minute-candle.model";
import FifteenMinuteCandle from "@/models/fifteen-minute-candle.model";
import fetchMinuteCandles from "@/services/candles/fetch-minute-candles";
import fetchQuarterCandles from "@/services/candles/fetch-quarter-candles";
import { fetchClosedMinuteFiveSecondCandles } from "@/services/candles/fetch-five-second-candles";
import saveFiveSecondCandles from "@/services/candles/save-five-second-candles";
import updateBos from "@/services/bos/update-bos.service";
import { MINUTE, QUARTER } from "@/services/chochs/choch-timeframes";
import resetChochs from "@/services/chochs/reset-chochs.service";
import updateChochs from "@/services/chochs/update-chochs.service";
import fetchMinuteCandlesAfterQuarter from "@/services/candles/fetch-minute-candles-after-quarter";

const ONE_MINUTE_SECONDS = 60;
const FIFTEEN_MINUTES_SECONDS = 15 * ONE_MINUTE_SECONDS;

const initializedSnapshots = new Map();

function sortByTime(candles = []) {
  return [...candles].sort((a, b) => a.time - b.time);
}

/**
 * Initialize the five candle datasets used by the trading engine:
 * 1. The 5-second candles that compose the latest closed M1 candle.
 * 2. Persisted one-minute candle history.
 * 3. Persisted completed fifteen-minute candle history.
 * 4. Completed one-minute candles after the latest completed M15 candle (memory only).
 * 5. The 15 persisted M1 candles that compose the latest completed M15 candle (memory only).
 */
export async function initializeCandles({ countback = 1440 } = {}) {
  if (!Number.isInteger(countback) || countback < 1 || countback > 10000) {
    throw new TypeError("countback must be an integer between 1 and 10000.");
  }

  await connectDB();

  const now = Math.floor(Date.now() / 1000);
  const currentMinuteStart = Math.floor(now / ONE_MINUTE_SECONDS) * ONE_MINUTE_SECONDS;

  const [previousMinuteCount, previousQuarterCount] = await Promise.all([
    MinuteCandle.countDocuments({}),
    FifteenMinuteCandle.countDocuments({}),
  ]);

  // M1 history is fetched once. Only fully closed candles are persisted.
  const fetchedMinutes = await fetchMinuteCandles({ countback });
  const minuteCandles = sortByTime(
    (Array.isArray(fetchedMinutes) ? fetchedMinutes : []).filter(
      (candle) =>
        Number.isFinite(candle.time) &&
        candle.time + ONE_MINUTE_SECONDS <= now
    )
  );

  if (minuteCandles.length === 0) {
    return {
      success: false,
      message: "Faraz returned no completed one-minute candles; existing history was left untouched.",
    };
  }

  // Fetch M15 history beginning at the quarter-hour containing the oldest M1.
  const firstQuarterStart =
    minuteCandles[0].time -
    (minuteCandles[0].time % FIFTEEN_MINUTES_SECONDS);

  const fetchedQuarters = await fetchQuarterCandles({
    from: firstQuarterStart,
    to: now,
  });

  const quarterCandles = sortByTime(
    (Array.isArray(fetchedQuarters) ? fetchedQuarters : []).filter(
      (candle) =>
        Number.isFinite(candle.time) &&
        candle.time + FIFTEEN_MINUTES_SECONDS <= now
    )
  );

  if (quarterCandles.length === 0) {
    return {
      success: false,
      message: "Faraz returned no completed fifteen-minute candles; existing history was left untouched.",
    };
  }

  const fiveSecondCandles = await fetchClosedMinuteFiveSecondCandles(
    minuteCandles.at(-1).time
  );

  // Replace persisted history only after both history fetches succeeded.
  await Promise.all([
    MinuteCandle.deleteMany({}),
    FifteenMinuteCandle.deleteMany({}),
  ]);
  // One at a time: both write the same config document.
  await resetChochs(MINUTE);
  await resetChochs(QUARTER);

  // The collections are empty now, so the unique index can always be built,
  // even if duplicates were stored before it existed.
  await Promise.all([
    MinuteCandle.createIndexes(),
    FifteenMinuteCandle.createIndexes(),
  ]);

  const [insertedMinutes, insertedQuarters] = await Promise.all([
    MinuteCandle.insertMany(minuteCandles),
    FifteenMinuteCandle.insertMany(quarterCandles),
  ]);
  await saveFiveSecondCandles(fiveSecondCandles);

  let config = await Config.findOne();

  if (!config) {
    config = await Config.create({});
  }

  config.lastMinuteCandleIndex = insertedMinutes.at(-1)?.index ?? 0;
  config.lastQuarterCandleIndex = insertedQuarters.at(-1)?.index ?? 0;
  await config.save();

  const latestQuarterCandle = quarterCandles[quarterCandles.length - 1];
  const latestQuarterStart = latestQuarterCandle.time;
  const latestQuarterEnd = latestQuarterStart + FIFTEEN_MINUTES_SECONDS;

  // Read the 15 M1 candles that compose the latest completed M15 candle.
  const quarterCompositionMinuteCandles = await MinuteCandle.find({
    time: {
      $gte: latestQuarterStart,
      $lt: latestQuarterEnd,
    },
  })
    .sort({ time: 1 })
    .lean();

  // Reuse the dedicated DB-backed service for M1 candles after the latest M15.
  // This does not make another Faraz request and does not persist temporary data.
  const elapsedMinuteSnapshot = await fetchMinuteCandlesAfterQuarter({
    quarterCandle: latestQuarterCandle,
    symbol: farazConfig.symbol,
    now,
  });

  const snapshot = {
    initializedAt: now,
    symbol: farazConfig.symbol,
    elapsedMinuteCandles: elapsedMinuteSnapshot.minuteCandles,
    quarterCompositionMinuteCandles,
    latestQuarterCandle,
  };

  initializedSnapshots.set(farazConfig.symbol || "default", snapshot);

  // Candle indexes start over, so CHOCHs are detected again from the first one.
  const minuteChochs = await updateChochs(MINUTE);
  const quarterChochs = await updateChochs(QUARTER);
  const bos = await updateBos();

  return {
    success: true,
    minuteChoch: {
      detected: minuteChochs.detected,
      inserted: minuteChochs.inserted,
    },
    quarterChoch: {
      detected: quarterChochs.detected,
      inserted: quarterChochs.inserted,
    },
    bos: { detected: bos.detected },
    minute: {
      previousCount: previousMinuteCount,
      deletedCount: previousMinuteCount,
      insertedCount: insertedMinutes.length,
      lastSavedIndex: config.lastMinuteCandleIndex,
    },
    quarter: {
      previousCount: previousQuarterCount,
      deletedCount: previousQuarterCount,
      insertedCount: insertedQuarters.length,
      lastSavedIndex: config.lastQuarterCandleIndex,
    },
    temporary: {
      fiveSecond: {
        count: fiveSecondCandles.length,
        expectedMax: 12,
      },
      elapsedMinute: {
        count: elapsedMinuteSnapshot.minuteCandles.length,
        from: latestQuarterEnd,
        to: currentMinuteStart,
      },
      quarterCompositionMinute: {
        count: quarterCompositionMinuteCandles.length,
        expected: 15,
        complete: quarterCompositionMinuteCandles.length === 15,
        quarterTime: latestQuarterStart,
      },
    },
  };
}

export function getInitializedCandleSnapshot(symbol = farazConfig.symbol) {
  return initializedSnapshots.get(symbol || "default") ?? null;
}

export function setInitializedCandleSnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== "object") {
    throw new TypeError("snapshot must be an object.");
  }

  initializedSnapshots.set(snapshot.symbol || "default", snapshot);
}

export function clearInitializedCandleSnapshots() {
  initializedSnapshots.clear();
}
