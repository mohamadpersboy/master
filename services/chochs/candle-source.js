/**
 * Where the detector looks candles up by index. "Between" leaves out both ends;
 * when prices are equal, the older candle is returned.
 */
export function createStoredCandles(CandleModel) {
  const between = (from, to) =>
    CandleModel.findOne({ index: { $gt: from, $lt: to } });

  return {
    at: (index) => CandleModel.findOne({ index }).lean(),
    lowestBetween: (from, to) =>
      between(from, to).sort({ low: 1, index: 1 }).lean(),
    highestBetween: (from, to) =>
      between(from, to).sort({ high: -1, index: 1 }).lean(),
  };
}

/**
 * Stored M15 candles continued by M1 candles in memory, whose indexes follow
 * the last M15 one. Min and Max are searched in both.
 */
export function continueWithMinutes(stored, minutes) {
  const pick = async (storedCandle, from, to, isBetter) => {
    let best = await storedCandle;

    for (const candle of minutes) {
      if (candle.index <= from || candle.index >= to) continue;
      if (!best || isBetter(candle, best)) best = candle;
    }

    return best;
  };

  return {
    // Only minutes: a Base is a turn between two candles of the same length. One
    // minute rarely passes the high or low of the 15 minutes before it, so the
    // last M15 candle would almost always look like a Base.
    at: async (index) =>
      minutes.find((candle) => candle.index === index) ?? null,
    lowestBetween: (from, to) =>
      pick(stored.lowestBetween(from, to), from, to, (a, b) => a.low < b.low),
    highestBetween: (from, to) =>
      pick(stored.highestBetween(from, to), from, to, (a, b) => a.high > b.high),
  };
}
