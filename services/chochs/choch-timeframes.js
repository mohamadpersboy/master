import FifteenMinuteCandle from "@/models/fifteen-minute-candle.model";
import FiveSecondCandle from "@/models/five-second-candle.model";
import MinuteCandle from "@/models/minute-candle.model";
import MinuteChoch from "@/models/minute-choch.model";
import QuarterChoch from "@/models/quarter-choch.model";
import TempMinuteChoch from "@/models/temp-minute-choch.model";
import TempQuarterChoch from "@/models/temp-quarter-choch.model";
import { createStoredCandles } from "@/services/chochs/candle-source";
import { TIMEFRAME_SECONDS } from "@/utils/timeframes";

/**
 * Everything that differs between the timeframes; the CHOCH rules are shared.
 * DetailCandleModel holds the smaller candles that compose one candle and tell
 * which side of it was broken first.
 */
export const MINUTE = {
  seconds: TIMEFRAME_SECONDS.minute,
  CandleModel: MinuteCandle,
  source: createStoredCandles(MinuteCandle),
  // Only the latest closed M1 candle has five-second candles.
  DetailCandleModel: FiveSecondCandle,
  ChochModel: MinuteChoch,
  TempChochModel: TempMinuteChoch,
  checkpointField: "lastMinuteChochCheckIndex",
  rulesVersionField: "minuteChochRulesVersion",
};

export const QUARTER = {
  seconds: TIMEFRAME_SECONDS.quarter,
  CandleModel: FifteenMinuteCandle,
  source: createStoredCandles(FifteenMinuteCandle),
  // M1 history is stored, so every M15 candle has its one-minute candles.
  DetailCandleModel: MinuteCandle,
  ChochModel: QuarterChoch,
  TempChochModel: TempQuarterChoch,
  checkpointField: "lastQuarterChochCheckIndex",
  rulesVersionField: "quarterChochRulesVersion",
};

const TIMEFRAMES = new Map([
  ["minute", MINUTE],
  ["quarter", QUARTER],
]);

/** The timeframe with this name in a URL, or undefined. */
export function getTimeframe(name) {
  return TIMEFRAMES.get(name);
}
