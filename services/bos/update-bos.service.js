import Bos from "@/models/bos.model";
import BosState from "@/models/bos-state.model";
import Config from "@/models/config.model";
import MinuteCandle from "@/models/minute-candle.model";
import MinuteChoch from "@/models/minute-choch.model";
import QuarterChoch from "@/models/quarter-choch.model";
import { BOS_RULES_VERSION, detectBos } from "@/services/bos/bos-detector";
import resetBos from "@/services/bos/reset-bos.service";

/**
 * Detect and save the BOSs of the M1 candles after the last checked one. Run it
 * after the CHOCH update of both timeframes: BOS levels come from M1 CHOCHs and
 * the direction to compare with from M15 ones.
 */
export default async function updateBos() {
  const [config, savedState, chochs, quarterChochs] = await Promise.all([
    Config.findOne().lean(),
    BosState.findOne().lean(),
    MinuteChoch.find({}).sort({ index: 1 }).lean(),
    QuarterChoch.find({}).sort({ index: 1 }).lean(),
  ]);
  const state =
    savedState?.rulesVersion === BOS_RULES_VERSION ? savedState : null;

  if (!state) {
    await resetBos();
  }

  const fromIndex = state?.lastIndex ?? 0;
  // Candles whose CHOCHs are not detected yet have to wait.
  const toIndex = config?.lastMinuteChochCheckIndex ?? 0;

  // Moves are measured from the levels, which are older than the new candles,
  // and FVGs and OBs from the candle before them.
  const firstIndex = Math.min(
    fromIndex + 1,
    ...[state?.bearish, state?.bullish]
      .filter(Boolean)
      .map((level) => level.open.index - 1)
  );
  const candles =
    toIndex > fromIndex
      ? await MinuteCandle.find({
          index: { $gt: firstIndex - 1, $lt: toIndex + 1 },
        })
          .sort({ index: 1 })
          .lean()
      : [];

  if (candles.length === 0) {
    return { fromIndex, lastCheckedIndex: fromIndex, detected: 0 };
  }

  const result = detectBos({
    candles,
    fromIndex,
    chochs,
    quarterChochs,
    state,
  });

  if (result.bos.length > 0) {
    await Bos.bulkWrite(
      result.bos.map((bos) => ({
        updateOne: {
          filter: { index: bos.index, type: bos.type },
          update: { $setOnInsert: bos },
          upsert: true,
        },
      })),
      { ordered: false }
    );
  }

  // Last, so an interrupted run is repeated from the old state.
  const lastCheckedIndex = candles.at(-1).index;
  await BosState.findOneAndUpdate(
    {},
    {
      $set: {
        ...result.state,
        lastIndex: lastCheckedIndex,
        rulesVersion: BOS_RULES_VERSION,
      },
    },
    { upsert: true }
  );

  return { fromIndex, lastCheckedIndex, detected: result.bos.length };
}
