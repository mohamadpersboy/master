import Config from "@/models/config.model";
import MinuteChoch from "@/models/minute-choch.model";
import TempMinuteChoch from "@/models/temp-minute-choch.model";

/**
 * Delete every minute CHOCH and the detection state, so the next detection
 * starts from the first candle. CHOCHs refer to candles by index, so this must
 * run whenever stored M1 candles are deleted or replaced.
 */
export default async function resetMinuteChochs() {
  const [deletedTempChochs, deletedChochs] = await Promise.all([
    TempMinuteChoch.deleteMany({}),
    MinuteChoch.deleteMany({}),
    Config.findOneAndUpdate(
      {},
      { $set: { lastMinuteChochCheckIndex: 0 } },
      { upsert: true, setDefaultsOnInsert: true }
    ),
  ]);

  return {
    minuteChochs: deletedChochs.deletedCount ?? 0,
    tempMinuteChochs: deletedTempChochs.deletedCount ?? 0,
  };
}
