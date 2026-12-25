import { NextResponse } from "next/server";

import connectDB from "@/lib/mongodb";
import getChartChochs from "@/services/chart/get-chart-chochs";

export const runtime = "nodejs";

export async function GET() {
  try {
    await connectDB();

    return NextResponse.json({ success: true, ...(await getChartChochs()) });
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
