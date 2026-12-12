import { NextResponse } from "next/server";

import connectDB from "@/lib/mongodb";
import MinuteChoch from "@/models/minute-choch.model";
import { detectChoChs } from "@/services/chochs/minute-choch.service";

export const runtime = "nodejs";

export async function POST(request) {
  try {
    const { searchParams } = new URL(request.url);
    const rawFromIndex = searchParams.get("fromIndex");
    const fromIndex = rawFromIndex === null ? 0 : Number(rawFromIndex);

    if (!Number.isInteger(fromIndex) || fromIndex < 0) {
      return NextResponse.json(
        {
          success: false,
          message: "fromIndex must be a non-negative integer.",
        },
        { status: 400 }
      );
    }

    await connectDB();

    const detectedChoChs = await detectChoChs(fromIndex);

    if (detectedChoChs.length === 0) {
      return NextResponse.json({
        success: true,
        detected: 0,
        inserted: 0,
        data: [],
      });
    }

    // Defensively deduplicate the batch before issuing database writes.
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

    // The unique compound index makes these upserts safe to retry.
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

    const insertedIds = Object.values(result.upsertedIds || {});
    const insertedChoChs =
      insertedIds.length > 0
        ? await MinuteChoch.find({ _id: { $in: insertedIds } }).lean()
        : [];

    return NextResponse.json({
      success: true,
      detected: detectedChoChs.length,
      inserted: result.upsertedCount,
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
