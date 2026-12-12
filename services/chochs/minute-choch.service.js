//=======================================================================//
//                           MINUTE CHOCH DETECTOR                       //
//=======================================================================//

export async function chockDetector(candle, primary, secondary) {
  if (!primary || !secondary) {
    throw new Error("Primary or Secondary CHOCH data not found.");
  }

  if (candle.index < 1) {
    return null;
  }

  // Values that will be populated when the condition bodies are implemented.
  const {
    previousCandle,
    minLowCandle,
    maxHighCandle,
    breakMin,
    breakMax,
    specialBearishChoch,
    specialBullishChoch,
  } = {};

  // BEARISH -> WAITING BASE
  if (primary.type === "bearish" && primary.base === null) {
    if (previousCandle?.high >= candle.high) {}
    if (specialBearishChoch) {}
  }

  // BEARISH -> WAITING BREAK
  if (
    primary.type === "bearish" &&
    primary.base !== null &&
    primary.break === null
  ) {
    if (candle.high > primary.base.high) {
    } else {
      if (specialBearishChoch) {}
    }

    if (primary.break !== null) {
      if (minLowCandle) {
        if (minLowCandle.low < primary.base.low) {
          if (minLowCandle.low > primary.break.low) {
            if (breakMin) {
            } else {
            }
          } else {
          }
        } else {
        }
      }

      if (primary.bearishCh !== null) {}
    }
  }

  // BEARISH -> SECONDARY / FIND CHOCH
  if (
    primary.type === "bearish" &&
    primary.base !== null &&
    primary.break !== null &&
    primary.min !== null &&
    primary.bearishCh === null
  ) {
    if (secondary.base === null && primary.break.index < candle.index) {
      if (previousCandle?.high >= candle.high) {}
    }

    if (secondary.base !== null) {
      if (candle.high > secondary.base.high) {}

      if (secondary.break !== null) {
        if (minLowCandle) {
          if (minLowCandle.low < secondary.base.low) {
            if (minLowCandle.low > secondary.break.low) {
              if (breakMin) {
              } else {
              }
            } else {
            }
          } else {
          }
        }

        if (secondary.min !== null) {}
        if (secondary.bearishCh !== null) {}
      }
    }

    if (
      primary.min !== null &&
      primary.bearishCh === null &&
      primary.min.low > candle.low
    ) {}
  }

  // BULLISH -> WAITING BASE
  if (primary.type === "bullish" && primary.base === null) {
    if (previousCandle?.low <= candle.low) {}
    if (specialBullishChoch) {}
  }

  // BULLISH -> WAITING BREAK
  if (
    primary.type === "bullish" &&
    primary.base !== null &&
    primary.break === null
  ) {
    if (candle.low < primary.base.low) {
    } else {
      if (specialBullishChoch) {}
    }

    if (primary.break !== null) {
      if (maxHighCandle) {
        if (maxHighCandle.high > primary.base.high) {
          if (breakMax) {
          } else {
          }
        } else {
        }
      }

      if (primary.bearishCh !== null) {}
    }
  }

  // BULLISH -> SECONDARY / FIND CHOCH
  if (
    primary.type === "bullish" &&
    primary.base !== null &&
    primary.break !== null &&
    primary.max !== null &&
    primary.bullishCh === null
  ) {
    if (secondary.base === null && primary.break.index < candle.index) {
      if (previousCandle?.low <= candle.low) {}
    }

    if (secondary.base !== null) {
      if (candle.low < secondary.base.low) {}

      if (secondary.break !== null) {
        if (maxHighCandle) {
          if (maxHighCandle.high > secondary.base.high) {
            if (maxHighCandle.high < secondary.break.high) {
              if (breakMax) {
              } else {
              }
            } else {
            }
          } else {
          }
        }

        if (secondary.max !== null) {}
        if (secondary.bullishCh !== null) {}
      }
    }

    if (
      primary.max !== null &&
      primary.bullishCh === null &&
      primary.max.high < candle.high
    ) {}
  }

  return null;
}
