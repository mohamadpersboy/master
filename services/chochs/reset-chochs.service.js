import Config from "@/models/config.model";
import resetBos from "@/services/bos/reset-bos.service";

/**
 * Delete every CHOCH of a timeframe and its detection state, so the next
 * detection starts from the first candle. CHOCHs refer to candles by index, so
 * this must run whenever stored candles of the timeframe are deleted or replaced.
 * BOSs are built on the CHOCHs of both timeframes, so they are deleted too.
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
    resetBos(),
  ]);

  return {
    chochs: deletedChochs.deletedCount ?? 0,
    tempChochs: deletedTempChochs.deletedCount ?? 0,
  };
}
