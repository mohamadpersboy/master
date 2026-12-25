import { Schema } from "mongoose";

import embeddedCandleSchema from "./embedded-candle.schema";

const tempChochSchema = new Schema(
  {
    name: {
      type: String,
      required: true,
      enum: ["primary", "secondary"],
      index: true,
    },
    type: {
      type: String,
      required: false,
      index: true,
    },
    base: {
      type: embeddedCandleSchema,
      default: null,
    },
    break: {
      type: embeddedCandleSchema,
      default: null,
    },
    min: {
      type: embeddedCandleSchema,
      default: null,
    },
    max: {
      type: embeddedCandleSchema,
      default: null,
    },
    bullishCh: {
      type: embeddedCandleSchema,
      default: null,
    },
    bearishCh: {
      type: embeddedCandleSchema,
      default: null,
    },
    breakMin: {
      type: Boolean,
      default: false,
    },
    breakMax: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

export default tempChochSchema;
