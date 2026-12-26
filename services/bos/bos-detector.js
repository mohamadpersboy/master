import findLastUnusedFvg from "@/services/fvg/find-fvg";
import findLastUnusedOb from "@/services/ob/find-ob";
import { TIMEFRAME_SECONDS } from "@/utils/timeframes";

/**
 * Raise this when a rule or a saved field changes. The BOSs saved with an older version are then
 * deleted and detected again from the first candle.
 */
export const BOS_RULES_VERSION = 4;

/**
 * A bearish BOS breaks a low and a bullish one a high; everything else is the
 * mirror image. "extreme" is the CHOCH and BOS field that holds the level.
 */
const SIDES = {
  bearish: {
    opposite: "bullish",
    price: "low",
    extreme: "min",
    isBeyond: (value, limit) => value < limit,
  },
  bullish: {
    opposite: "bearish",
    price: "high",
    extreme: "max",
    isBeyond: (value, limit) => value > limit,
  },
};

const createLevel = (open, { standard, percents50 = null, start = null }) =>
  open ? { open, update: null, standard, percents50, start } : null;

/**
 * Take the two levels through the M1 candles after fromIndex, oldest first.
 *
 * candles must be sorted and reach back to the candle before the older of the
 * two levels. chochs
 * and quarterChochs are the confirmed M1 and M15 CHOCHs, sorted by index.
 * Returns the BOSs found and the new state; nothing is changed or saved.
 */
export function detectBos({
  candles,
  fromIndex = 0,
  chochs,
  quarterChochs,
  state,
}) {
  const levels = {
    bearish: state?.bearish ? { ...state.bearish } : null,
    bullish: state?.bullish ? { ...state.bullish } : null,
  };
  const chochPositions = new Map(
    chochs.map((choch, position) => [choch.index, position])
  );
  const found = [];
  let previousBos = state?.previousBos ?? null;

  for (const [position, candle] of candles.entries()) {
    if (candle.index <= fromIndex) continue;

    const chochPosition = chochPositions.get(candle.index);
    const choch = chochs[chochPosition];

    if (!levels.bearish && !levels.bullish) {
      // A level is known only once the CHOCH that gives it is complete.
      if (chochPosition > 0) {
        Object.assign(levels, startLevels(chochs[chochPosition - 1], choch));
      }
      if (!levels.bearish && !levels.bullish) continue;
    }

    for (const type of ["bearish", "bullish"]) {
      updateLevel(levels, type, candles, position, choch);
    }

    for (const type of ["bearish", "bullish"]) {
      if (!breaksLevel(levels[type], type, candle)) continue;

      const bos = createBos(levels[type], type, candles, position, previousBos);
      const { opposite } = SIDES[type];

      bos.isMatched =
        findLastChochType(quarterChochs, candle) === type;
      found.push(bos);
      previousBos = {
        type,
        standard: bos.standard,
        return: bos.return,
      };

      // The far end of the move is the new opposite level. Price has come all
      // the way back from it, so it has passed the 50% by definition.
      levels[type] = null;
      levels[opposite] = createLevel(bos[SIDES[opposite].extreme], {
        standard: true,
      });
      break;
    }
  }

  return { bos: found, state: { ...levels, previousBos } };
}

/**
 * The first two CHOCHs give the first two levels: a bearish then a bullish one
 * give the high of the first and the low of the second.
 */
function startLevels(first, second) {
  const type = SIDES[second.type].opposite;

  // A Special CHOCH has already passed the level of the CHOCH before it: that
  // level is gone, and price has come all the way back from the other one.
  if (!second.break) {
    return {
      [type]: createLevel(second[SIDES[type].extreme], { standard: true }),
    };
  }

  return {
    [second.type]: createLevel(first[SIDES[second.type].extreme], {
      standard: true,
    }),
    [type]: createLevel(second[SIDES[type].extreme], { standard: false }),
  };
}

/**
 * A missing level appears when price comes back 50% of the move since the
 * opposite level, or when a CHOCH against the move comes first. A level made by
 * a CHOCH becomes standard when price reaches the 50% later.
 */
function updateLevel(levels, type, candles, position, choch) {
  const { opposite, extreme } = SIDES[type];
  const level = levels[type];

  if (level?.standard || !levels[opposite]) return;

  const retrace = measureRetrace(levels[opposite], type, candles, position);

  if (level) {
    if (retrace.reached) {
      level.standard = true;
      level.percents50 = retrace.percents50;
      level.start = retrace.start;
    }
  } else if (retrace.reached) {
    levels[type] = createLevel(retrace.candle, {
      standard: true,
      percents50: retrace.percents50,
      start: retrace.start,
    });
  } else if (choch?.type === opposite) {
    levels[type] = createLevel(choch[extreme], { standard: false });
  }
}

function measureRetrace(oppositeLevel, type, candles, position) {
  const { opposite, price, isBeyond } = SIDES[type];
  const start = oppositeLevel.open;
  const oppositePrice = SIDES[opposite].price;
  const end = findExtreme(candles, position, start.index, type);
  const percents50 = (start[oppositePrice] + end[price]) / 2;
  const candle = candles[position];

  return {
    start,
    candle: end,
    percents50,
    // Inside the candle that made the extreme, the order is unknown.
    reached:
      end.index !== candle.index &&
      !isBeyond(candle[oppositePrice], percents50),
  };
}

/** Whether the candle closes beyond the level. A wick alone moves the level. */
function breaksLevel(level, type, candle) {
  if (!level) return false;

  const { price, isBeyond } = SIDES[type];
  const limit = (level.update ?? level.open)[price];

  if (isBeyond(candle.close, limit)) return true;
  if (isBeyond(candle[price], limit)) level.update = candle;

  return false;
}

function createBos(level, type, candles, position, previousBos) {
  const { opposite, extreme } = SIDES[type];
  const close = candles[position];
  const isReturn = previousBos?.type === opposite;
  // FVGs and OBs are searched from the candle before the level's candle.
  const range = [
    Math.max(
      candles.findIndex(({ index }) => index === level.open.index) - 1,
      0
    ),
    position,
  ];

  return {
    index: close.index,
    type,
    open: level.open,
    update: level.update,
    close,
    [extreme]: level.open,
    [SIDES[opposite].extreme]: findExtreme(
      candles,
      position,
      level.open.index + 1,
      opposite
    ),
    percents50: level.percents50,
    start: level.start,
    standard:
      level.standard ||
      (isReturn && (previousBos.standard || previousBos.return)),
    return: isReturn,
    fvg: findLastUnusedFvg(type, candles, ...range),
    ob: findLastUnusedOb(type, candles, ...range),
  };
}

/** The lowest (bearish) or highest (bullish) candle; the oldest when equal. */
function findExtreme(candles, position, fromIndex, type) {
  const { price, isBeyond } = SIDES[type];
  let best = candles[position];

  for (let i = position - 1; candles[i]?.index >= fromIndex; i -= 1) {
    if (!isBeyond(best[price], candles[i][price])) best = candles[i];
  }

  return best;
}

/** The type of the latest M15 CHOCH that was complete when the candle closed. */
function findLastChochType(quarterChochs, candle) {
  const now = candle.time + TIMEFRAME_SECONDS.minute;

  return quarterChochs.findLast(
    (choch) =>
      choch[`${choch.type}Ch`].time + TIMEFRAME_SECONDS.quarter <= now
  )?.type;
}
