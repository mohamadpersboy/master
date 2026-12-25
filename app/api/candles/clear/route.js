import { NextResponse } from "next/server";

import connectDB from "@/lib/mongodb";
import Config from "@/models/config.model";
import FiveSecondCandle from "@/models/five-second-candle.model";
import MinuteCandle from "@/models/minute-candle.model";
import FifteenMinuteCandle from "@/models/fifteen-minute-candle.model";
import { clearInitializedCandleSnapshots } from "@/services/candles/initialize-candles.service";
import { clearCachedMinuteCandlesAfterQuarter } from "@/services/candles/fetch-minute-candles-after-quarter";
import { MINUTE, QUARTER } from "@/services/chochs/choch-timeframes";
import resetChochs from "@/services/chochs/reset-chochs.service";

export const runtime = "nodejs";

export async function DELETE() {
  try {
    await connectDB();

    const [minuteResult, quarterResult, fiveSecondResult] = await Promise.all([
      MinuteCandle.deleteMany({}),
      FifteenMinuteCandle.deleteMany({}),
      FiveSecondCandle.deleteMany({}),
    ]);

    const minuteChochs = await resetChochs(MINUTE);
    const quarterChochs = await resetChochs(QUARTER);

    const config = await Config.findOneAndUpdate(
      {},
      {
        $set: {
          lastMinuteCandleIndex: 0,
          lastQuarterCandleIndex: 0,
        },
      },
      {
        new: true,
        upsert: true,
        setDefaultsOnInsert: true,
      }
    );

    clearInitializedCandleSnapshots();
    clearCachedMinuteCandlesAfterQuarter();

    return NextResponse.json({
      success: true,
      deleted: {
        minute: minuteResult.deletedCount ?? 0,
        quarter: quarterResult.deletedCount ?? 0,
        fiveSecond: fiveSecondResult.deletedCount ?? 0,
        minuteChochs: minuteChochs.chochs,
        tempMinuteChochs: minuteChochs.tempChochs,
        quarterChochs: quarterChochs.chochs,
        tempQuarterChochs: quarterChochs.tempChochs,
      },
      reset: {
        lastMinuteCandleIndex: config.lastMinuteCandleIndex,
        lastQuarterCandleIndex: config.lastQuarterCandleIndex,
      },
      temporary: {
        cleared: true,
      },
    });
  } catch (error) {
    console.error("Clear candles error:", error);

    return NextResponse.json(
      {
        success: false,
        message: error.message || "Failed to clear candles.",
      },
      { status: 500 }
    );
  }
}
