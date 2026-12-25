import { NextResponse } from "next/server";

import connectDB from "@/lib/mongodb";
import getChartBos from "@/services/chart/get-chart-bos";

export const runtime = "nodejs";

export async function GET() {
  try {
    await connectDB();

    return NextResponse.json({ success: true, ...(await getChartBos()) });
  } catch (error) {
    console.error("Get chart BOS error:", error);

    return NextResponse.json(
      { success: false, message: error.message || "Failed to get chart BOS." },
      { status: 500 }
    );
  }
}
