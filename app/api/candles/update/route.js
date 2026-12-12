import { NextResponse } from "next/server";

import connectDB from "@/lib/mongodb";
import { updateCandles } from "@/services/candles/update-candles.service";

export const runtime = "nodejs";

export async function POST() {
  try {
    await connectDB();
    const result = await updateCandles();

    return NextResponse.json(result, {
      status: result.success ? 200 : 409,
    });
  } catch (error) {
    console.error("Update candles error:", error);

    return NextResponse.json(
      {
        success: false,
        message: error.message || "Failed to update candles.",
      },
      { status: 500 }
    );
  }
}
