import { NextResponse } from "next/server";

import connectDB from "@/lib/mongodb";
import Config from "@/models/config.model";
import MinuteCandle from "@/models/minute-candle.model";
import MinuteChoch from "@/models/minute-choch.model";
import { detectChoChs } from "@/services/chochs/minute-choch.service";

export const runtime = "nodejs";

export async function POST() {
  try {
    await connectDB();

    let config = await Config.findOne();

    if (!config) {
      config = await Config.create({});
    }

    const fromIndex = config.lastMinuteChochCheckIndex ?? 0;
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

    return NextResponse.json({
      success: true,
      fromIndex,
      lastCheckedIndex: config.lastMinuteChochCheckIndex,
      detected: detectedChoChs.length,
      inserted,
      data: insertedChoChs,
    });
  } catch (error) {
    console.error("Update minute CHOCHs error:", error);

    return NextResponse.json(
      {
        success: false,
        message: error.message || "Failed to update minute CHOCHs.",
      },
      { status: 500 }
    );
  }
}
