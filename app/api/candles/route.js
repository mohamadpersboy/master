import { NextResponse } from "next/server";

import connectDB from "@/lib/mongodb";
import FiveSecondCandle from "@/models/five-second-candle.model";
import MinuteCandle from "@/models/minute-candle.model";
import FifteenMinuteCandle from "@/models/fifteen-minute-candle.model";
import {
  getInitializedCandleSnapshot,
} from "@/services/candles/initialize-candles.service";
import {
  getCachedMinuteCandlesAfterQuarter,
} from "@/services/candles/fetch-minute-candles-after-quarter";

export const runtime = "nodejs";

/**
 * Return all persisted and process-local candle datasets in one response.
 * MongoDB is the source of truth for M1/M15 history and for the five-second
 * candles of the latest closed minute. The other temporary datasets are
 * returned from the in-memory snapshot created by initialize/update.
 */
export async function GET() {
  try {
    await connectDB();

    const [minuteCandles, fifteenMinuteCandles, fiveSecondCandles] =
      await Promise.all([
        MinuteCandle.find({}).sort({ time: 1 }).lean(),
        FifteenMinuteCandle.find({}).sort({ time: 1 }).lean(),
        FiveSecondCandle.find({}).sort({ time: 1 }).lean(),
      ]);

    const snapshot = getInitializedCandleSnapshot();
    const cachedElapsedMinutes = getCachedMinuteCandlesAfterQuarter();

    const temporaryCandles = {
      fiveSecond: fiveSecondCandles,
      minuteAfterLatestFifteenMinute:
        snapshot?.elapsedMinuteCandles ??
        cachedElapsedMinutes?.minuteCandles ??
        [],
      minuteCompositionOfLatestFifteenMinute:
        snapshot?.quarterCompositionMinuteCandles ?? [],
    };

    return NextResponse.json({
      success: true,
      symbol: snapshot?.symbol ?? null,
      snapshot: {
        available: Boolean(snapshot),
        initializedAt: snapshot?.initializedAt ?? null,
        updatedAt: snapshot?.updatedAt ?? null,
      },
      persistent: {
        minute: {
          count: minuteCandles.length,
          candles: minuteCandles,
        },
        fifteenMinute: {
          count: fifteenMinuteCandles.length,
          candles: fifteenMinuteCandles,
        },
      },
      temporary: {
        available: Boolean(
          snapshot || cachedElapsedMinutes || fiveSecondCandles.length > 0
        ),
        fiveSecond: {
          count: temporaryCandles.fiveSecond.length,
          candles: temporaryCandles.fiveSecond,
        },
        minuteAfterLatestFifteenMinute: {
          count: temporaryCandles.minuteAfterLatestFifteenMinute.length,
          candles: temporaryCandles.minuteAfterLatestFifteenMinute,
        },
        minuteCompositionOfLatestFifteenMinute: {
          count:
            temporaryCandles.minuteCompositionOfLatestFifteenMinute.length,
          expected: 15,
          complete:
            temporaryCandles.minuteCompositionOfLatestFifteenMinute.length ===
            15,
          candles:
            temporaryCandles.minuteCompositionOfLatestFifteenMinute,
        },
      },
    });
  } catch (error) {
    console.error("Get candles error:", error);

    return NextResponse.json(
      {
        success: false,
        message: error.message || "Failed to get candles.",
      },
      { status: 500 }
    );
  }
}
