import mongoose, { Schema } from "mongoose";

import embeddedCandleSchema from "./embedded-candle.schema";

const candle = { type: embeddedCandleSchema, default: null };

// A price range that starts at a candle: the middle one of the three of an FVG,
// or the Base of an OB.
const zoneSchema = new Schema(
  {
    index: { type: Number, required: true },
    time: { type: Number, required: true },
    high: { type: Number, required: true },
    low: { type: Number, required: true },
  },
  { _id: false }
);

const bosSchema = new Schema(
  {
    index: { type: Number, required: true },
    type: { type: String, required: true, enum: ["bearish", "bullish"] },
    // The candle that made the level, the last wick that moved it, and the
    // candle that closed beyond it.
    open: { ...candle, required: true },
    update: candle,
    close: { ...candle, required: true },
    // The level's candle and the far end of the move that broke it.
    min: candle,
    max: candle,
    // The middle of the move from "start" to the level.
    percents50: { type: Number, default: null },
    start: candle,
    standard: { type: Boolean, required: true },
    return: { type: Boolean, required: true },
    isMatched: { type: Boolean, required: true },
    // The last ones that price had not come back into when the BOS closed.
    fvg: { type: zoneSchema, default: null },
    ob: { type: zoneSchema, default: null },
  },
  { timestamps: true }
);

bosSchema.index({ index: 1, type: 1 }, { unique: true });

const Bos = mongoose.models.Bos || mongoose.model("Bos", bosSchema, "bos");

export default Bos;
