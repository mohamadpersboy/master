import Config from "@/models/config.model";
import {
  CHOCH_RULES_VERSION,
  followCandles,
} from "@/services/chochs/choch-detector";
import { continueWithMinutes } from "@/services/chochs/candle-source";
import { MINUTE, QUARTER } from "@/services/chochs/choch-timeframes";

const inMemory = (structure) => ({ ...structure, save: async () => {} });

/**
 * Continue the M15 structures over the closed M1 candles that no closed M15
 * candle covers yet, with the M1 rules. Nothing is saved: once the next M15
 * candle closes, the M15 detection decides and the minutes start over.
 *
 * Returns null when there is nothing to continue. The indexes of the returned
 * minutes follow the last M15 candle, because Min and Max are searched in both.
 */
export default async function detectEarlyQuarterChochs() {
  const { CandleModel, ChochModel, TempChochModel } = QUARTER;
  const [config, lastQuarter, lastChoch, saved] = await Promise.all([
    Config.findOne().lean(),
    CandleModel.findOne().sort({ index: -1 }).lean(),
    ChochModel.findOne().sort({ index: -1 }).lean(),
    TempChochModel.find({}).lean(),
  ]);
  const primary = saved.find(({ name }) => name === "primary");
  const secondary = saved.find(({ name }) => name === "secondary");

  // The saved structures must stand exactly at the last M15 candle. Before the
  // first CHOCH they do not hold the whole state (see followCandles).
  if (
    !lastQuarter ||
    !lastChoch ||
    !primary ||
    !secondary ||
    config?.[QUARTER.rulesVersionField] !== CHOCH_RULES_VERSION ||
    config[QUARTER.checkpointField] !== lastQuarter.index
  ) {
    return null;
  }

  const stored = await MINUTE.CandleModel.find({
    time: { $gte: lastQuarter.time + QUARTER.seconds },
  })
    .sort({ time: 1 })
    .lean();

  if (stored.length === 0) {
    return null;
  }

  const minutes = stored.map((candle, position) => ({
    ...candle,
    index: lastQuarter.index + 1 + position,
  }));
  const structures = {
    primary: inMemory(primary),
    secondary: inMemory(secondary),
  };
  const chochs = await followCandles(
    { ...MINUTE, source: continueWithMinutes(QUARTER.source, minutes) },
    minutes,
    structures,
    lastChoch
  );

  return {
    minutes,
    chochs,
    temporary: [structures.primary, structures.secondary],
  };
}
