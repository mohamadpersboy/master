//=======================================================================//
//                             DETECT CHOCHS                             //
//=======================================================================//

/**
 * Raise this when a rule changes. The CHOCHs saved with an older version are
 * then deleted and detected again from the first candle.
 */
export const CHOCH_RULES_VERSION = 2;

/**
 * Detect the CHOCHs of every candle after fromIndex. The rules are the same in
 * every timeframe; see choch-timeframes.js for what differs.
 */
export async function detectChoChs(timeframe, fromIndex = 0) {
  const { CandleModel, ChochModel } = timeframe;
  const { primary, secondary } = await getOrCreateTempChoch(timeframe);

  const candles = await CandleModel.find({
    index: { $gt: fromIndex },
  })
    .sort({ index: 1 })
    .lean();

  const lastChoch = await ChochModel.findOne().sort({ index: -1 }).lean();

  return followCandles(timeframe, candles, { primary, secondary }, lastChoch);
}

/**
 * Take the structures through the candles, oldest first, and return the CHOCHs
 * found. The structures are changed and saved on the way.
 */
export async function followCandles(
  timeframe,
  candles,
  { primary, secondary },
  previousChoch
) {
  // Special CHOCH compares with the latest CHOCH. Those found in this run are
  // persisted only after it ends, so the latest one is tracked here.
  let lastChoch = previousChoch;

  // Nothing tells the direction before the first CHOCH, and Special CHOCH needs
  // an earlier one. Following only one direction could wait forever for a Break,
  // so both are followed and the first one to complete a CHOCH wins.
  let bullishStart = lastChoch ? null : createBullishStart();

  const chochs = [];
  const detectedKeys = new Set();

  for (const [position, candle] of candles.entries()) {
    const detect = (structures) =>
      chochDetector(
        timeframe,
        candle,
        structures.primary,
        structures.secondary,
        lastChoch,
        candles[position - 1]
      );

    let choch = await detect({ primary, secondary });

    if (bullishStart) {
      const bullishChoch = await detect(bullishStart);

      if (!choch && bullishChoch) {
        choch = bullishChoch;
        await resetChoch(primary, "bearish");
        await resetChoch(secondary, "");
      }

      if (choch) {
        bullishStart = null;
      }
    }

    if (!choch) {
      continue;
    }

    lastChoch = choch;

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

export const EMPTY_STRUCTURE = {
  base: null,
  break: null,
  min: null,
  max: null,
  bullishCh: null,
  bearishCh: null,
  breakMin: false,
  breakMax: false,
};

async function getOrCreateTempChoch({ TempChochModel }) {
  const getOrCreate = async (name, type) =>
    (await TempChochModel.findOne({ name })) ??
    (await TempChochModel.create({ name, type, ...EMPTY_STRUCTURE }));

  return {
    primary: await getOrCreate("primary", "bearish"),
    secondary: await getOrCreate("secondary", ""),
  };
}

/**
 * The bullish structures followed next to the saved bearish ones until the
 * first CHOCH. They are not saved: without a CHOCH, detection starts over.
 */
function createBullishStart() {
  const create = (type) => ({ type, ...EMPTY_STRUCTURE, save: async () => {} });

  return { primary: create("bullish"), secondary: create("") };
}

//=======================================================================//
//                             CHOCH DETECTOR                            //
//=======================================================================//

async function chochDetector(
  timeframe,
  candle,
  primary,
  secondary,
  lastChoch = null,
  knownPreviousCandle = null
) {
  if (!primary || !secondary) {
    throw new Error("Primary or Secondary CHOCH data not found.");
  }

  const { source } = timeframe;

  if (candle.index < 1) {
    return null;
  }

  // Within a run the previous candle is already loaded; only the first needs a read.
  const previousCandle =
    knownPreviousCandle ?? (await source.at(candle.index - 1));

  // The candle that completed the last CHOCH cannot also be the next Base.
  const canPreviousBeBase =
    !lastChoch || previousCandle?.index > lastChoch.index;

  //===================================================================//
  //                  BEARISH -> WAITING BASE                          //
  //===================================================================//

  if (
    primary.type === "bearish" &&
    primary.base === null &&
    canPreviousBeBase
  ) {
    if (previousCandle?.high > candle.high) {
      primary.base = previousCandle;
      await primary.save();
    }
  }

  // Special CHOCH stays possible until Break is found.
  if (
    primary.type === "bearish" &&
    primary.break === null &&
    !(primary.base !== null && candle.high > primary.base.high)
  ) {
    const specialChoch = await createBearishSpecialChoch(
      source,
      candle,
      primary,
      lastChoch
    );

    if (specialChoch) {
      return specialChoch;
    }
  }

  //===================================================================//
  //                  BEARISH -> WAITING BREAK                         //
  //===================================================================//

  if (
    primary.type === "bearish" &&
    primary.base !== null &&
    primary.min === null &&
    primary.bearishCh === null
  ) {
    if (primary.break === null && candle.high > primary.base.high) {
      primary.break = candle;
      await primary.save();
    }

    if (primary.break !== null) {
      const minLowCandle = await source.lowestBetween(
        primary.base.index,
        primary.break.index
      );

      if (minLowCandle) {
        if (minLowCandle.low < primary.base.low) {
          if (primary.break.low < minLowCandle.low) {
            const breakOrder = getBearishBreakOrder(
              primary.base,
              minLowCandle,
              await findDetailCandles(timeframe, primary.break)
            );

            if (breakOrder === "min-first") {
              primary.min = primary.break;
              primary.breakMin = true;
            } else if (breakOrder === "break-first") {
              primary.min = minLowCandle;
              primary.bearishCh = primary.break;
              primary.max = primary.break;
            }
          } else {
            primary.min = minLowCandle;
          }
        } else {
          primary.base = null;
          primary.break = null;
        }

        await primary.save();
      }
    }

    if (primary.bearishCh !== null) {
      const choch = createChochFromPrimary(primary);

      await resetChoch(primary, "bullish");
      await resetChoch(secondary, "");

      return choch;
    }
  }

  //===================================================================//
  //              BEARISH -> SECONDARY / FIND CHOCH                   //
  //===================================================================//

  if (
    primary.type === "bearish" &&
    primary.base !== null &&
    primary.break !== null &&
    primary.min !== null &&
    primary.bearishCh === null
  ) {
    // The primary Break cannot also be the secondary Base.
    if (
      secondary.base === null &&
      primary.break.index < previousCandle?.index
    ) {
      if (previousCandle?.high > candle.high) {
        secondary.base = previousCandle;
        secondary.type = "bearish";
        await secondary.save();
      }
    }

    if (secondary.base !== null && secondary.min === null) {
      if (secondary.break === null && candle.high > secondary.base.high) {
        secondary.break = candle;
        await secondary.save();
      }

      if (secondary.break !== null) {
        const minLowCandle = await source.lowestBetween(
          secondary.base.index,
          secondary.break.index
        );

        if (minLowCandle) {
          if (minLowCandle.low < secondary.base.low) {
            if (secondary.break.low < minLowCandle.low) {
              const breakOrder = getBearishBreakOrder(
                secondary.base,
                minLowCandle,
                await findDetailCandles(timeframe, secondary.break)
              );

              if (breakOrder === "min-first") {
                secondary.min = secondary.break;
                secondary.breakMin = true;
              } else if (breakOrder === "break-first") {
                secondary.min = minLowCandle;
                secondary.bearishCh = secondary.break;
                secondary.max = secondary.break;
              }
            } else {
              secondary.min = minLowCandle;
            }
          } else {
            secondary.base = null;
            secondary.break = null;
          }

          await secondary.save();
        }
      }
    }

    // A completed secondary CHOCH must be returned before secondary is reset.
    if (secondary.bearishCh !== null) {
      const choch = createChochFromPrimary(secondary);

      await resetChoch(primary, "bullish");
      await resetChoch(secondary, "");

      return choch;
    }

    // A valid secondary structure becomes the new primary structure.
    if (secondary.min !== null) {
      const nextPrimary = {
        base: secondary.base,
        break: secondary.break,
        min: secondary.min,
        max: null,
        bullishCh: null,
        bearishCh: null,
        breakMin: secondary.breakMin,
        breakMax: false,
      };

      await resetChoch(primary, "bearish");
      Object.assign(primary, nextPrimary);
      await primary.save();
      await resetChoch(secondary, "");
    }

    if (
      primary.min !== null &&
      primary.bearishCh === null &&
      primary.min.low > candle.low
    ) {
      primary.bearishCh = candle;
      primary.max = await highestFrom(
        source,
        primary.break.index,
        candle.index
      );
      await primary.save();

      const choch = createChochFromPrimary(primary);

      await resetChoch(primary, "bullish");
      await resetChoch(secondary, "");

      return choch;
    }
  }

  //===================================================================//
  //                   BULLISH -> WAITING BASE                         //
  //===================================================================//

  if (
    primary.type === "bullish" &&
    primary.base === null &&
    canPreviousBeBase
  ) {
    if (previousCandle?.low < candle.low) {
      primary.base = previousCandle;
      await primary.save();
    }
  }

  // Special CHOCH stays possible until Break is found.
  if (
    primary.type === "bullish" &&
    primary.break === null &&
    !(primary.base !== null && candle.low < primary.base.low)
  ) {
    const specialChoch = await createBullishSpecialChoch(
      source,
      candle,
      primary,
      lastChoch
    );

    if (specialChoch) {
      return specialChoch;
    }
  }

  //===================================================================//
  //                   BULLISH -> WAITING BREAK                        //
  //===================================================================//

  if (
    primary.type === "bullish" &&
    primary.base !== null &&
    primary.max === null &&
    primary.bullishCh === null
  ) {
    if (primary.break === null && candle.low < primary.base.low) {
      primary.break = candle;
      await primary.save();
    }

    if (primary.break !== null) {
      const maxHighCandle = await source.highestBetween(
        primary.base.index,
        primary.break.index
      );

      if (maxHighCandle) {
        if (maxHighCandle.high > primary.base.high) {
          if (primary.break.high > maxHighCandle.high) {
            const breakOrder = getBullishBreakOrder(
              primary.base,
              maxHighCandle,
              await findDetailCandles(timeframe, primary.break)
            );

            if (breakOrder === "max-first") {
              primary.max = primary.break;
              primary.breakMax = true;
            } else if (breakOrder === "break-first") {
              primary.max = maxHighCandle;
              primary.bullishCh = primary.break;
              primary.min = primary.break;
            }
          } else {
            primary.max = maxHighCandle;
          }
        } else {
          primary.base = null;
          primary.break = null;
        }

        await primary.save();
      }
    }

    if (primary.bullishCh !== null) {
      const choch = createChochFromPrimary(primary);

      await resetChoch(primary, "bearish");
      await resetChoch(secondary, "");

      return choch;
    }
  }

  //===================================================================//
  //              BULLISH -> SECONDARY / FIND CHOCH                   //
  //===================================================================//

  if (
    primary.type === "bullish" &&
    primary.base !== null &&
    primary.break !== null &&
    primary.max !== null &&
    primary.bullishCh === null
  ) {
    // The primary Break cannot also be the secondary Base.
    if (
      secondary.base === null &&
      primary.break.index < previousCandle?.index
    ) {
      if (previousCandle?.low < candle.low) {
        secondary.base = previousCandle;
        secondary.type = "bullish";
        await secondary.save();
      }
    }

    if (secondary.base !== null && secondary.max === null) {
      if (secondary.break === null && candle.low < secondary.base.low) {
        secondary.break = candle;
        await secondary.save();
      }

      if (secondary.break !== null) {
        const maxHighCandle = await source.highestBetween(
          secondary.base.index,
          secondary.break.index
        );

        if (maxHighCandle) {
          if (maxHighCandle.high > secondary.base.high) {
            if (secondary.break.high > maxHighCandle.high) {
              const breakOrder = getBullishBreakOrder(
                secondary.base,
                maxHighCandle,
                await findDetailCandles(timeframe, secondary.break)
              );

              if (breakOrder === "max-first") {
                secondary.max = secondary.break;
                secondary.breakMax = true;
              } else if (breakOrder === "break-first") {
                secondary.max = maxHighCandle;
                secondary.bullishCh = secondary.break;
                secondary.min = secondary.break;
              }
            } else {
              secondary.max = maxHighCandle;
            }
          } else {
            secondary.base = null;
            secondary.break = null;
          }

          await secondary.save();
        }
      }
    }

    // A completed secondary CHOCH must be returned before secondary is reset.
    if (secondary.bullishCh !== null) {
      const choch = createChochFromPrimary(secondary);

      await resetChoch(primary, "bearish");
      await resetChoch(secondary, "");

      return choch;
    }

    // A valid secondary structure becomes the new primary structure.
    if (secondary.max !== null) {
      const nextPrimary = {
        base: secondary.base,
        break: secondary.break,
        min: null,
        max: secondary.max,
        bullishCh: null,
        bearishCh: null,
        breakMin: false,
        breakMax: secondary.breakMax,
      };

      await resetChoch(primary, "bullish");
      Object.assign(primary, nextPrimary);
      await primary.save();
      await resetChoch(secondary, "");
    }

    if (
      primary.max !== null &&
      primary.bullishCh === null &&
      primary.max.high < candle.high
    ) {
      primary.bullishCh = candle;
      primary.min = await lowestFrom(
        source,
        primary.break.index,
        candle.index
      );
      await primary.save();

      const choch = createChochFromPrimary(primary);

      await resetChoch(primary, "bearish");
      await resetChoch(secondary, "");

      return choch;
    }
  }

  return null;
}

//=======================================================================//
//                     BEARISH / BULLISH BREAK ORDER                    //
//=======================================================================//

function getBearishBreakOrder(base, min, detailCandles) {
  if (detailCandles.length === 0) {
    // Without smaller candles there is no detail: assume Min was broken first.
    return "min-first";
  }

  for (const candle of detailCandles) {
    const breakHit = candle.high >= base.high;
    const minHit = candle.low <= min.low;

    // If both happen in one smaller candle, Break is considered first.
    if (breakHit) {
      return "break-first";
    }

    if (minHit) {
      return "min-first";
    }
  }

  // Incomplete detail cannot settle the order: use the same assumption.
  return "min-first";
}

function getBullishBreakOrder(base, max, detailCandles) {
  if (detailCandles.length === 0) {
    // Without smaller candles there is no detail: assume Max was broken first.
    return "max-first";
  }

  for (const candle of detailCandles) {
    const breakHit = candle.low <= base.low;
    const maxHit = candle.high >= max.high;

    // If both happen in one smaller candle, Break is considered first.
    if (breakHit) {
      return "break-first";
    }

    if (maxHit) {
      return "max-first";
    }
  }

  // Incomplete detail cannot settle the order: use the same assumption.
  return "max-first";
}

/** The smaller candles inside one candle, matched by time, oldest first. */
async function findDetailCandles({ DetailCandleModel, seconds }, candle) {
  return DetailCandleModel.find({
    time: { $gte: candle.time, $lt: candle.time + seconds },
  })
    .sort({ time: 1 })
    .lean();
}

//=======================================================================//
//                    MIN / MAX FROM A CH OR BREAK CANDLE                //
//=======================================================================//

// The Min/Max after a CH or Break can be that candle itself, so it is included.
// The current candle is not: it is the one that completes the CHOCH.
function lowestFrom(source, from, candleIndex) {
  return source.lowestBetween(from - 1, candleIndex);
}

function highestFrom(source, from, candleIndex) {
  return source.highestBetween(from - 1, candleIndex);
}

//=======================================================================//
//                     CREATE BEARISH / BULLISH SPECIAL CHOCH           //
//=======================================================================//

async function createBearishSpecialChoch(
  source,
  candle,
  primary,
  lastChoch
) {
  if (!lastChoch?.min || !lastChoch?.bullishCh) {
    return null;
  }

  if (lastChoch.min.low <= candle.low) {
    return null;
  }

  const maxHighCandle = await highestFrom(
    source,
    lastChoch.bullishCh.index,
    candle.index
  );

  primary.base = null;
  primary.bullishCh = lastChoch.bullishCh;
  primary.bearishCh = candle;
  primary.max = maxHighCandle;

  const choch = createChochFromPrimary(primary);

  await resetChoch(primary, "bullish");

  return choch;
}

async function createBullishSpecialChoch(
  source,
  candle,
  primary,
  lastChoch
) {
  if (!lastChoch?.max || !lastChoch?.bearishCh) {
    return null;
  }

  if (lastChoch.max.high >= candle.high) {
    return null;
  }

  const minLowCandle = await lowestFrom(
    source,
    lastChoch.bearishCh.index,
    candle.index
  );

  primary.base = null;
  primary.bearishCh = lastChoch.bearishCh;
  primary.bullishCh = candle;
  primary.min = minLowCandle;

  const choch = createChochFromPrimary(primary);

  await resetChoch(primary, "bearish");

  return choch;
}

//=======================================================================//
//                         CREATE CHOCH FROM STATE                      //
//=======================================================================//

function createChochFromPrimary(source) {
  const index =
    source.type === "bearish"
      ? (source.bearishCh?.index ?? source.bullishCh?.index)
      : (source.bullishCh?.index ?? source.bearishCh?.index);

  return {
    index,
    type: source.type,
    base: source.base,
    break: source.break,
    min: source.min,
    max: source.max,
    bullishCh: source.bullishCh,
    bearishCh: source.bearishCh,
    breakMin: source.breakMin,
    breakMax: source.breakMax,
  };
}

//=======================================================================//
//                              RESET CHOCH                              //
//=======================================================================//

async function resetChoch(doc, type) {
  doc.type = type;
  doc.base = null;
  doc.break = null;
  doc.min = null;
  doc.max = null;
  doc.bearishCh = null;
  doc.bullishCh = null;
  doc.breakMin = false;
  doc.breakMax = false;

  return doc.save();
}
