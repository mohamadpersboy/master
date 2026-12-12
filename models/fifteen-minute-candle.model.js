import mongoose from "mongoose";
import candleSchema from "./candle.schema";

const FifteenMinuteCandle =
  mongoose.models.FifteenMinuteCandle ||
  mongoose.model("FifteenMinuteCandle", candleSchema, "fifteen-minute-candle");

export default FifteenMinuteCandle;
