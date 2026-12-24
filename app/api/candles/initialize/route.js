import { NextResponse } from "next/server";

import connectDB from "@/lib/mongodb";
import { initializeCandles } from "@/services/candles/initialize-candles.service";

export const runtime = "nodejs";

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const rawCountback = searchParams.get("countback");
    const countback = rawCountback === null ? 1440 : Number(rawCountback);

    if (!Number.isInteger(countback) || countback < 1 || countback > 10000) {
      return NextResponse.json(
        {
          success: false,
          message: "countback must be an integer between 1 and 10000.",
        },
        { status: 400 }
      );
    }

    await connectDB();
    const result = await initializeCandles({ countback });

    return NextResponse.json(result, {
      status: result.success ? 200 : 502,
    });
  } catch (error) {
    // Two overlapping runs try to store the same candles; the database keeps one.
    if (error?.code === 11000) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Another initialization was running at the same time. Wait for it to finish, then run this again.",
        },
        { status: 409 }
      );
    }

    console.error("Initialize candles error:", error);

    return NextResponse.json(
      {
        success: false,
        message: error.message || "Failed to initialize candles.",
      },
      { status: 500 }
    );
  }
}
