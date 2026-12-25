import { Schema } from "mongoose";
import mongoosePaginate from "mongoose-paginate-v2";

import embeddedCandleSchema from "./embedded-candle.schema";

const chochSchema = new Schema(
  {
    index: {
      type: Number,
      required: true,
      index: true,
    },
    type: {
      type: String,
      required: true,
      index: true,
    },
    base: {
      type: embeddedCandleSchema,
      required: false,
    },
    break: {
      type: embeddedCandleSchema,
      required: false,
    },
    min: {
      type: embeddedCandleSchema,
      required: false,
    },
    max: {
      type: embeddedCandleSchema,
      required: false,
    },
    bullishCh: {
      type: embeddedCandleSchema,
      required: false,
    },
    bearishCh: {
      type: embeddedCandleSchema,
      required: false,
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

chochSchema.index({ index: 1, type: 1 }, { unique: true });

chochSchema.plugin(mongoosePaginate);

export default chochSchema;
