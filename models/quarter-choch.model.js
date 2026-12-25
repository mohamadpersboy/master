import mongoose from "mongoose";

import chochSchema from "./choch.schema";

const QuarterChoch =
  mongoose.models.QuarterChoch ||
  mongoose.model("QuarterChoch", chochSchema, "quarter_chochs");

export default QuarterChoch;
