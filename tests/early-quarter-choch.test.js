import { beforeEach, describe, expect, it, vi } from "vitest";

import { GET as getChochs } from "@/app/api/chart/chochs/route";
import Config from "@/models/config.model";
import FifteenMinuteCandle from "@/models/fifteen-minute-candle.model";
import FiveSecondCandle from "@/models/five-second-candle.model";
import MinuteCandle from "@/models/minute-candle.model";
import QuarterChoch from "@/models/quarter-choch.model";
import TempQuarterChoch from "@/models/temp-quarter-choch.model";
import {
  CHOCH_RULES_VERSION,
  EMPTY_STRUCTURE,
} from "@/services/chochs/choch-detector";

vi.mock("@/lib/mongodb", () => ({ default: async () => {} }));

const fakeModel = vi.hoisted(() => async () => {
  const { createFakeModel } = await import("./helpers/fake-model");
  return { default: createFakeModel() };
});

vi.mock("@/models/bos.model", fakeModel);
vi.mock("@/models/bos-state.model", fakeModel);
vi.mock("@/models/config.model", fakeModel);
vi.mock("@/models/fifteen-minute-candle.model", fakeModel);
vi.mock("@/models/five-second-candle.model", fakeModel);
vi.mock("@/models/minute-candle.model", fakeModel);
vi.mock("@/models/minute-choch.model", fakeModel);
vi.mock("@/models/quarter-choch.model", fakeModel);
vi.mock("@/models/temp-minute-choch.model", fakeModel);
vi.mock("@/models/temp-quarter-choch.model", fakeModel);

const START = 1_800_000_000;
const LAST = 6;
const LIVE = START + (LAST + 1) * 900;

const readChart = async (timeframe = "quarter") =>
  (
    await getChochs(
      new Request(`https://master.test/api/chart/chochs?timeframe=${timeframe}`)
    )
  ).json();

describe.each(["bearish", "bullish"])("%s, after the last M15 candle", (type) => {
  // Prices are written for the bearish flow; bullish is the mirror image.
  const bearish = type === "bearish";
  const opposite = bearish ? "bullish" : "bearish";
  const extreme = bearish ? "min" : "max";
  const candle = (time, index, [high, low]) => {
    const [h, l] = bearish ? [high, low] : [200 - low, 200 - high];
    return { index, time, open: l, high: h, low: l, close: h };
  };
  const quarter = (index, row) => candle(START + index * 900, index, row);

  // The last CHOCH closed on candle 1; its far extreme is out of reach.
  const QUARTERS = [
    [100, 90],
    [105, 92],
    [110, 100], // Base
    [106, 98],
    [104, 95], // Min
    [112, 103], // Break
    [111, 101],
  ].map((row, index) => [index, row]);
  const at = (index) => quarter(...QUARTERS[index]);

  const saveState = (primary) => {
    TempQuarterChoch.docs = [
      { name: "primary", ...EMPTY_STRUCTURE, type, ...primary },
      { name: "secondary", ...EMPTY_STRUCTURE, type: "" },
    ];
  };
  const saveMinutes = (rows) => {
    // M1 has its own, much higher indexes.
    MinuteCandle.docs = [[150, 50], ...rows].map((row, index) =>
      candle(LIVE + (index - 1) * 60, 9000 + index, row)
    );
  };
  const waitingForCh = () => ({ base: at(2), break: at(5), [extreme]: at(4) });

  beforeEach(() => {
    FiveSecondCandle.docs = [];
    FifteenMinuteCandle.docs = QUARTERS.map(([index]) => at(index));
    QuarterChoch.docs = [
      {
        index: 1,
        type: opposite,
        [`${opposite}Ch`]: at(1),
        [`${type}Ch`]: at(0),
        [extreme]: { ...at(0), ...(bearish ? { low: 1 } : { high: 199 }) },
      },
    ];
    Config.docs = [
      {
        lastQuarterChochCheckIndex: LAST,
        quarterChochRulesVersion: CHOCH_RULES_VERSION,
      },
    ];
  });

  it("completes an M15 structure without saving anything", async () => {
    saveState(waitingForCh());
    saveMinutes([[110, 104], [114, 100], [101, 94]]);
    const before = JSON.stringify([TempQuarterChoch.docs, QuarterChoch.docs]);

    const { early, minutes, chochs } = await readChart();

    expect(early).toMatchObject([
      {
        type,
        special: false,
        candles: {
          base: { index: 2 },
          [`${type}Ch`]: { time: LIVE + 120 },
          // The far extreme after Break is a minute, not an M15 candle.
          [bearish ? "max" : "min"]: { time: LIVE + 60 },
        },
      },
    ]);
    expect(minutes.map(({ index }) => index)).toEqual([7, 8, 9]);
    expect(chochs).toHaveLength(1);
    expect(JSON.stringify([TempQuarterChoch.docs, QuarterChoch.docs])).toBe(before);
  });

  it("starts a new Base in the minutes after a reset", async () => {
    saveState({});
    saveMinutes([[108, 104], [109, 103], [107, 102]]);

    const { early, temporary } = await readChart();

    expect(early).toEqual([]);
    // Not the last M15 candle, although it is beyond the first minute.
    expect(temporary).toMatchObject([
      { id: "primary", candles: { base: { time: LIVE + 60 } } },
    ]);
  });

  it("finds Min/Max among the M15 candles for a Break in the minutes", async () => {
    saveState({ base: at(2) });
    FifteenMinuteCandle.docs[5] = quarter(5, [109, 103]);
    saveMinutes([[108, 104], [111, 105]]);

    const { temporary } = await readChart();

    expect(temporary[0].candles).toMatchObject({
      break: { time: LIVE + 60 },
      [extreme]: { index: 4 },
    });
  });

  it("does not continue from structures that are behind the candles", async () => {
    saveState(waitingForCh());
    saveMinutes([[101, 94]]);
    Config.docs[0].lastQuarterChochCheckIndex = LAST - 1;

    expect(await readChart()).toMatchObject({ early: [], minutes: [] });
  });

  it("drops the minutes once their M15 candle is detected", async () => {
    saveState(waitingForCh());
    saveMinutes([[101, 94]]);
    expect((await readChart()).early).toHaveLength(1);
    expect((await readChart("minute")).minutes).toEqual([]);

    FifteenMinuteCandle.docs.push(quarter(LAST + 1, [101, 94]));
    Config.docs[0].lastQuarterChochCheckIndex = LAST + 1;
    expect(await readChart()).toMatchObject({ early: [], minutes: [] });
  });
});
