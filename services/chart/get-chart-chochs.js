import { KEY_CANDLE_ROLES } from "@/utils/key-candles";

function toStructure(choch, { id, temporary }) {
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
    // Only Special CHOCHs are saved without Base and Break.
    special: !temporary && !choch.base && !choch.break,
    candles,
  };
}

/**
 * Every confirmed CHOCH of a timeframe, newest first, and the primary/secondary structures
 * still being formed. The database keeps only the current temporary state.
 */
export default async function getChartChochs({ ChochModel, TempChochModel }) {
  const [chochs, temporary] = await Promise.all([
    ChochModel.find({}).sort({ index: -1 }).lean(),
    TempChochModel.find({}).sort({ name: 1 }).lean(),
  ]);

  return {
    chochs: chochs.map((choch) =>
      toStructure(choch, {
        id: `${choch.index}:${choch.type}`,
        temporary: false,
      })
    ),
    temporary: temporary
      .map((choch) => toStructure(choch, { id: choch.name, temporary: true }))
      .filter((structure) => Object.keys(structure.candles).length > 0),
  };
}
