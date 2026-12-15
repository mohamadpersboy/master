import { NextResponse } from "next/server";

import connectDB from "@/lib/mongodb";
import Config from "@/models/config.model";
import MinuteChoch from "@/models/minute-choch.model";
import TempMinuteChoch from "@/models/temp-minute-choch.model";

export const runtime = "nodejs";

export async function GET(request) {
  try {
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

    const result = await MinuteChoch.paginate(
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
    console.error("Get minute CHOCHs error:", error);

    return NextResponse.json(
      {
        success: false,
        message: error.message || "Failed to get minute CHOCHs.",
      },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  try {
    await connectDB();

    const [deletedTempChochs, deletedChochs] = await Promise.all([
      TempMinuteChoch.deleteMany({}),
      MinuteChoch.deleteMany({}),
    ]);

    const config = await Config.findOneAndUpdate(
      {},
      { $set: { lastMinuteChochCheckIndex: 0 } },
      {
        new: true,
        upsert: true,
        setDefaultsOnInsert: true,
      }
    );

    return NextResponse.json({
      success: true,
      deleted: {
        minuteChochs: deletedChochs.deletedCount ?? 0,
        tempMinuteChochs: deletedTempChochs.deletedCount ?? 0,
      },
      reset: {
        lastMinuteChochCheckIndex: config.lastMinuteChochCheckIndex,
      },
    });
  } catch (error) {
    console.error("Delete minute CHOCHs error:", error);

    return NextResponse.json(
      {
        success: false,
        message: error.message || "Failed to delete minute CHOCHs.",
      },
      { status: 500 }
    );
  }
}
