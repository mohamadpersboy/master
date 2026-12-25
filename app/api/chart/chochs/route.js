import { NextResponse } from "next/server";

import connectDB from "@/lib/mongodb";
import getChartChochs from "@/services/chart/get-chart-chochs";
import { getTimeframe } from "@/services/chochs/choch-timeframes";

export const runtime = "nodejs";

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const timeframe = getTimeframe(searchParams.get("timeframe") ?? "minute");

    if (!timeframe) {
      return NextResponse.json(
        { success: false, message: "timeframe must be minute or quarter." },
        { status: 400 }
      );
    }

    await connectDB();

    return NextResponse.json({
      success: true,
      ...(await getChartChochs(timeframe)),
    });
  } catch (error) {
    console.error("Get chart CHOCHs error:", error);

    return NextResponse.json(
      {
        success: false,
        message: error.message || "Failed to get chart CHOCHs.",
      },
      { status: 500 }
    );
  }
}
