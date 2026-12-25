import { NextResponse } from "next/server";

import connectDB from "@/lib/mongodb";
import { getTimeframe } from "@/services/chochs/choch-timeframes";
import updateChochs from "@/services/chochs/update-chochs.service";

export const runtime = "nodejs";

export async function POST(_request, { params }) {
  try {
    const { timeframe: name } = await params;
    const timeframe = getTimeframe(name);

    if (!timeframe) {
      return NextResponse.json(
        { success: false, message: "timeframe must be minute or quarter." },
        { status: 404 }
      );
    }

    await connectDB();
    const result = await updateChochs(timeframe);

    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    console.error("Update CHOCHs error:", error);

    return NextResponse.json(
      {
        success: false,
        message: error.message || "Failed to update CHOCHs.",
      },
      { status: 500 }
    );
  }
}
