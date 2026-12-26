/**
 * Tell in which shown candle a one-minute candle lies. After the last shown
 * M15 candle the chart shows the minutes themselves, so those keep their time.
 */
export function createCandlePlacer(seconds, lastCandleTime) {
  return (time) => {
    const start = time - (time % seconds);
    return start > lastCandleTime ? time : start;
  };
}

/** Move everything a BOS or an open level points to onto the shown candles. */
export function placeBos(bos, place) {
  const move = (point) => ({ ...point, time: place(point.time) });

  return {
    ...bos,
    from: move(bos.from),
    ...(bos.candles && {
      candles: Object.fromEntries(
        Object.entries(bos.candles).map(([key, point]) => [key, move(point)])
      ),
    }),
  };
}
