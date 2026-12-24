import { NextResponse } from "next/server";

import connectDB from "@/lib/mongodb";
import updateMinuteChochs from "@/services/chochs/update-minute-chochs.service";

export const runtime = "nodejs";

export async function POST() {
  try {
    await connectDB();
    const result = await updateMinuteChochs();

    return NextResponse.json({ success: true, ...result });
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
