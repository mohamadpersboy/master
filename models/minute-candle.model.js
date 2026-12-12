import mongoose from "mongoose";
import candleSchema from "./candle.schema";

const MinuteCandle =
  mongoose.models.MinuteCandle ||
  mongoose.model("MinuteCandle", candleSchema, "minute-candle");

export default MinuteCandle;
