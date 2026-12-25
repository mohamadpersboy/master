import { NextResponse } from "next/server";

import connectDB from "@/lib/mongodb";
import { getTimeframe } from "@/services/chochs/choch-timeframes";
import resetChochs from "@/services/chochs/reset-chochs.service";

export const runtime = "nodejs";

export async function GET(request, { params }) {
  try {
    const { timeframe: name } = await params;
    const timeframe = getTimeframe(name);

    if (!timeframe) {
      return NextResponse.json(
        { success: false, message: "timeframe must be minute or quarter." },
        { status: 404 }
      );
    }

    const { searchParams } = new URL(request.url);
    const page = Number(searchParams.get("page") ?? 1);
    const limit = Number(searchParams.get("limit") ?? 10);
    const sort = Number(searchParams.get("sort") ?? 1);

    if (
      !Number.isInteger(page) ||
      page < 1 ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 100 ||
      ![1, -1].includes(sort)
    ) {
      return NextResponse.json(
        {
          success: false,
          message:
            "page must be a positive integer, limit must be between 1 and 100, and sort must be 1 or -1.",
        },
        { status: 400 }
      );
    }

    await connectDB();

    const result = await timeframe.ChochModel.paginate(
      {},
      {
        page,
        limit,
        sort: { index: sort },
        lean: true,
      }
    );

    return NextResponse.json({
      success: true,
      data: result.docs,
      pagination: {
        totalDocs: result.totalDocs,
        totalPages: result.totalPages,
        currentPage: result.page,
        limit: result.limit,
        hasNextPage: result.hasNextPage,
        hasPrevPage: result.hasPrevPage,
        nextPage: result.nextPage,
        prevPage: result.prevPage,
      },
    });
  } catch (error) {
    console.error("Get CHOCHs error:", error);

    return NextResponse.json(
      {
        success: false,
        message: error.message || "Failed to get CHOCHs.",
      },
      { status: 500 }
    );
  }
}

export async function DELETE(_request, { params }) {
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

    const deleted = await resetChochs(timeframe);

    return NextResponse.json({
      success: true,
      deleted,
      reset: { [timeframe.checkpointField]: 0 },
    });
  } catch (error) {
    console.error("Delete CHOCHs error:", error);

    return NextResponse.json(
      {
        success: false,
        message: error.message || "Failed to delete CHOCHs.",
      },
      { status: 500 }
    );
  }
}
