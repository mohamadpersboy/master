import { NextResponse } from "next/server";

import connectDB from "@/lib/mongodb";
import getChartCandles from "@/services/chart/get-chart-candles";
import { getTimeframe } from "@/services/chochs/choch-timeframes";

export const runtime = "nodejs";

const DEFAULT_LIMIT = 1000;
const MAX_LIMIT = 5000;

function readInteger(searchParams, name) {
  const value = searchParams.get(name);
  return value === null ? undefined : Number(value === "" ? NaN : value);
}

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const timeframe = getTimeframe(searchParams.get("timeframe") ?? "minute");
    const before = readInteger(searchParams, "before");
    const after = readInteger(searchParams, "after");
    const limit = readInteger(searchParams, "limit") ?? DEFAULT_LIMIT;

    if (!timeframe) {
      return NextResponse.json(
        { success: false, message: "timeframe must be minute or quarter." },
        { status: 400 }
      );
    }

    if (
      [before, after].some(
        (time) => time !== undefined && !Number.isInteger(time)
      ) ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > MAX_LIMIT
    ) {
      return NextResponse.json(
        {
          success: false,
          message: `before and after must be Unix times in seconds, and limit must be between 1 and ${MAX_LIMIT}.`,
        },
        { status: 400 }
      );
    }

    await connectDB();

    return NextResponse.json({
      success: true,
      ...(await getChartCandles(timeframe, { before, after, limit })),
    });
  } catch (error) {
    console.error("Get chart candles error:", error);

    return NextResponse.json(
      {
        success: false,
        message: error.message || "Failed to get chart candles.",
      },
      { status: 500 }
    );
  }
}
