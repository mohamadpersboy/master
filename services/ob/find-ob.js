import { getFvgAt } from "@/services/fvg/find-fvg";

/**
 * A bullish OB is a falling candle whose high is broken later; the bearish one
 * is the mirror image. "broken" is the side that breaks, "far" the other one.
 */
const SIDES = {
  bullish: { broken: "high", far: "low", isBeyond: (a, b) => a > b },
  bearish: { broken: "low", far: "high", isBeyond: (a, b) => a < b },
};

/**
 * The last unused OB among the candles from position "first" to "last", or
 * null. An OB without a Break by then does not count. It is used once a candle
 * after its Break goes into its zone; an exact touch does not count.
 */
export default function findLastUnusedOb(type, candles, first, last) {
  const { broken, far, isBeyond } = SIDES[type];
  let found = null;

  // The search for the next OB starts after the Break of the one before it.
  for (let from = first; from <= last; ) {
    const base = findBase(type, candles, from, last);
    if (base === null) break;

    const { breakPosition, updated } = findBreak(type, candles, base, last);
    if (breakPosition === null) break;

    const candle = candles[base];
    const fvg = updated ? null : findFirstFvg(type, candles, breakPosition, last);
    // The whole candle counts only when the gap begins right at it.
    const isWhole = fvg !== null && !isBeyond(fvg[far], candle[broken]);
    const near = isWhole ? candle[broken] : candle.open;
    const isUsed = candles
      .slice(breakPosition + 1, last + 1)
      .some((later) => isBeyond(near, later[far]));

    if (!isUsed) {
      found = {
        index: candle.index,
        time: candle.time,
        high: Math.max(near, candle[far]),
        low: Math.min(near, candle[far]),
      };
    }

    from = breakPosition + 1;
  }

  return found;
}

/** Of the candles against the move, the farthest one; the oldest when equal. */
function findBase(type, candles, from, last) {
  const { far, isBeyond } = SIDES[type];
  let base = null;

  for (let i = from; i <= last; i += 1) {
    if (!isBeyond(candles[i].open, candles[i].close)) continue;
    if (base === null || isBeyond(candles[base][far], candles[i][far])) base = i;
  }

  return base;
}

/** The first close beyond the Base. A wick alone moves the price to break. */
function findBreak(type, candles, base, last) {
  const { broken, isBeyond } = SIDES[type];
  let limit = candles[base][broken];
  let updated = false;

  for (let i = base + 1; i <= last; i += 1) {
    if (isBeyond(candles[i].close, limit)) {
      return { breakPosition: i, updated };
    }
    if (isBeyond(candles[i][broken], limit)) {
      limit = candles[i][broken];
      updated = true;
    }
  }

  return { breakPosition: null, updated };
}

/** The first FVG whose middle candle is the Break or a later one, used or not. */
function findFirstFvg(type, candles, from, last) {
  for (let i = from; i < last; i += 1) {
    const fvg = getFvgAt(type, candles, i);
    if (fvg) return fvg;
  }

  return null;
}
