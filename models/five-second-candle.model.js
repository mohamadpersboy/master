import mongoose from "mongoose";
import candleSchema from "./candle.schema";

const FiveSecondCandle =
  mongoose.models.FiveSecondCandle ||
  mongoose.model("FiveSecondCandle", candleSchema, "five-second-candle");

export default FiveSecondCandle;
