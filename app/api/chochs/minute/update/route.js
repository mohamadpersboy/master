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

    // Avoid inserting the same CHOCH more than once when an update is retried.
    const indexes = [...new Set(detectedChoChs.map((choch) => choch.index))];
    const existingChoChs = await MinuteChoch.find({
      index: { $in: indexes },
    })
      .select({ index: 1, type: 1 })
      .lean();

    const existingKeys = new Set(
      existingChoChs.map((choch) => `${choch.index}:${choch.type}`)
    );
    const newChoChs = detectedChoChs.filter(
      (choch) => !existingKeys.has(`${choch.index}:${choch.type}`)
    );

    const insertedChoChs =
      newChoChs.length > 0
        ? await MinuteChoch.insertMany(newChoChs, { ordered: false })
        : [];

    return NextResponse.json({
      success: true,
      detected: detectedChoChs.length,
      inserted: insertedChoChs.length,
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
