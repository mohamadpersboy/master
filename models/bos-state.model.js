import mongoose, { Schema } from "mongoose";

import embeddedCandleSchema from "./embedded-candle.schema";

const levelSchema = new Schema(
  {
    open: { type: embeddedCandleSchema, required: true },
    update: { type: embeddedCandleSchema, default: null },
    standard: { type: Boolean, required: true },
    percents50: { type: Number, default: null },
    start: { type: embeddedCandleSchema, default: null },
  },
  { _id: false }
);

const previousBosSchema = new Schema(
  {
    type: { type: String, required: true },
    standard: { type: Boolean, required: true },
    return: { type: Boolean, required: true },
  },
  { _id: false }
);

/**
 * One document: where BOS detection stands. The levels and the last checked
 * candle are written together, so an interrupted run cannot separate them.
 */
const bosStateSchema = new Schema(
  {
    lastIndex: { type: Number, required: true },
    rulesVersion: { type: Number, required: true },
    bearish: { type: levelSchema, default: null },
    bullish: { type: levelSchema, default: null },
    previousBos: { type: previousBosSchema, default: null },
  },
  { timestamps: true }
);

const BosState =
  mongoose.models.BosState ||
  mongoose.model("BosState", bosStateSchema, "bos_states");

export default BosState;
