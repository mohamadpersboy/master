import MinuteCandle from "@/models/minute-candle.model";
import TempMinuteChoch from "@/models/temp-minute-choch.model";
import { getInitializedCandleSnapshot } from "@/services/candles/initialize-candles.service";

//=======================================================================//
//                          DETECT MINUTE CHOCH                          //
//=======================================================================//

export async function detectChoChs(fromIndex = 0) {
  const { primary, secondary } = await getOrCreateTempChoch();

  const candles = await MinuteCandle.find({
    index: { $gt: fromIndex },
  })
    .sort({ index: 1 })
    .lean();

  const lastCandle = candles.at(-1);
  const candleSnapshot = getInitializedCandleSnapshot();
  const temporaryFiveSecondCandles = Array.isArray(
    candleSnapshot?.fiveSecondCandles
  )
    ? candleSnapshot.fiveSecondCandles
    : [];

  const chochs = [];
  const detectedKeys = new Set();

  for (const candle of candles) {
    // Temporary five-second candles are used only for the latest M1 candle.
    const fiveSecondCandles =
      candle.index === lastCandle?.index ? temporaryFiveSecondCandles : [];

    const choch = await chochDetector(
      candle,
      primary,
      secondary,
      fiveSecondCandles
    );

    if (!choch) {
      continue;
    }

    const key = `${choch.index}:${choch.type}`;

    if (detectedKeys.has(key)) {
      continue;
    }

    detectedKeys.add(key);
    chochs.push(choch);
  }

  return chochs;
}

//=======================================================================//
//                       GET OR CREATE TEMP CHOCH                        //
//=======================================================================//

export async function getOrCreateTempChoch() {
  let primary = await TempMinuteChoch.findOne({ name: "primary" });

  if (!primary) {
    primary = await TempMinuteChoch.create({
      name: "primary",
      type: "bearish",
      base: null,
      break: null,
      min: null,
      max: null,
      bullishCh: null,
      bearishCh: null,
      breakMin: false,
      breakMax: false,
    });
  }

  let secondary = await TempMinuteChoch.findOne({ name: "secondary" });

  if (!secondary) {
    secondary = await TempMinuteChoch.create({
      name: "secondary",
      type: "",
      base: null,
      break: null,
      min: null,
      max: null,
      bullishCh: null,
      bearishCh: null,
      breakMin: false,
      breakMax: false,
    });
  }

  return { primary, secondary };
}

//=======================================================================//
//                           MINUTE CHOCH DETECTOR                       //
//=======================================================================//

export async function chochDetector(
  candle,
  primary,
  secondary,
  fiveSecondCandles = []
) {
  // Five-second candles come from the caller's in-memory snapshot; never query them here.
  void fiveSecondCandles;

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
