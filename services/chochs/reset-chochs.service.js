import Config from "@/models/config.model";

/**
 * Delete every CHOCH of a timeframe and its detection state, so the next
 * detection starts from the first candle. CHOCHs refer to candles by index, so
 * this must run whenever stored candles of the timeframe are deleted or replaced.
 */
export default async function resetChochs({
  ChochModel,
  TempChochModel,
  checkpointField,
}) {
  const [deletedTempChochs, deletedChochs] = await Promise.all([
    TempChochModel.deleteMany({}),
    ChochModel.deleteMany({}),
    Config.findOneAndUpdate(
      {},
      { $set: { [checkpointField]: 0 } },
      { upsert: true, setDefaultsOnInsert: true }
    ),
  ]);

  return {
    chochs: deletedChochs.deletedCount ?? 0,
    tempChochs: deletedTempChochs.deletedCount ?? 0,
  };
}
