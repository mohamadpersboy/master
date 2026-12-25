import { NextResponse } from "next/server";

import connectDB from "@/lib/mongodb";
import updateBos from "@/services/bos/update-bos.service";

export const runtime = "nodejs";

export async function POST() {
  try {
    await connectDB();

    return NextResponse.json({ success: true, ...(await updateBos()) });
  } catch (error) {
    console.error("Update BOS error:", error);

    return NextResponse.json(
      { success: false, message: error.message || "Failed to update BOS." },
      { status: 500 }
    );
  }
}
