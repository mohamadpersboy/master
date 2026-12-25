import { Schema } from "mongoose";

/** A copy of a candle inside another document. */
const embeddedCandleSchema = new Schema(
  {
    index: {
      type: Number,
      required: true,
    },
    open: {
      type: Number,
      required: true,
    },
    high: {
      type: Number,
      required: true,
    },
    low: {
      type: Number,
      required: true,
    },
    close: {
      type: Number,
      required: true,
    },
    time: {
      type: Number,
      required: true,
      index: true,
    },
    formattedTime: {
      type: String,
      required: true,
    },
  },
  {
    _id: false,
  }
);

export default embeddedCandleSchema;
