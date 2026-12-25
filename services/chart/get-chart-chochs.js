import { QUARTER } from "@/services/chochs/choch-timeframes";
import detectEarlyQuarterChochs from "@/services/chochs/detect-early-quarter-chochs";
import { KEY_CANDLE_ROLES } from "@/utils/key-candles";

function toStructure(choch, { id, temporary, early = false }) {
  const candles = {};

  for (const { key } of KEY_CANDLE_ROLES) {
    if (choch[key]) {
      candles[key] = { index: choch[key].index, time: choch[key].time };
    }
  }

  return {
    id,
    index: choch.index ?? null,
    type: choch.type,
    temporary,
    // Only completed Special CHOCHs have no Base and Break.
    special: (!temporary || early) && !choch.base && !choch.break,
    candles,
  };
}

/**
 * Every confirmed CHOCH of a timeframe, newest first, and the primary/secondary
 * structures still being formed. The database keeps only the current ones.
 *
 * M15 is continued over the minutes after its last closed candle: "early" holds
 * the CHOCHs found there, "minutes" those candles, and the structures being
 * formed are the continued ones.
 */
export default async function getChartChochs(timeframe) {
  const { ChochModel, TempChochModel } = timeframe;
  const [chochs, saved, continued] = await Promise.all([
    ChochModel.find({}).sort({ index: -1 }).lean(),
    TempChochModel.find({}).sort({ name: 1 }).lean(),
    timeframe === QUARTER ? detectEarlyQuarterChochs() : null,
  ]);
  const early = continued?.chochs ?? [];

  return {
    chochs: chochs.map((choch) =>
      toStructure(choch, {
        id: `${choch.index}:${choch.type}`,
        temporary: false,
      })
    ),
    early: early
      .map((choch) =>
        toStructure(choch, {
          id: `early:${choch.index}:${choch.type}`,
          temporary: true,
          early: true,
        })
      )
      .reverse(),
    temporary: (continued?.temporary ?? saved)
      .map((choch) => toStructure(choch, { id: choch.name, temporary: true }))
      .filter((structure) => Object.keys(structure.candles).length > 0),
    minutes: (continued?.minutes ?? []).map(
      ({ index, open, high, low, close, time }) => ({
        index,
        open,
        high,
        low,
        close,
        time,
        minute: true,
      })
    ),
  };
}
