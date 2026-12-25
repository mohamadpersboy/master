import mongoose from "mongoose";

import chochSchema from "./choch.schema";

const MinuteChoch =
  mongoose.models.MinuteChoch ||
  mongoose.model("MinuteChoch", chochSchema, "minute_chochs");

export default MinuteChoch;
