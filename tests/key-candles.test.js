import { expect, it } from "vitest";

import { collectKeyCandles, describeRoles } from "@/utils/key-candles";

const at = (time) => ({ index: time, time });

function structure(overrides) {
  return {
    id: "a",
    type: "bearish",
    temporary: false,
    special: false,
    candles: {},
    ...overrides,
  };
}

it("names every role of a candle and lets the most important one lead", () => {
  const roles = collectKeyCandles([
    structure({ candles: { base: at(1), min: at(3), break: at(3) } }),
  ]).get(3);

  expect(describeRoles(roles)).toBe("Break + Min");
  expect(roles[0]).toMatchObject({ key: "break", side: "above" });
});

it("puts Base and Break of a bullish structure below the candle", () => {
  const keyCandles = collectKeyCandles([
    structure({ type: "bullish", candles: { base: at(1), break: at(2) } }),
  ]);

  expect(keyCandles.get(1)[0].side).toBe("below");
  expect(keyCandles.get(2)[0].side).toBe("below");
});

it("lets a confirmed role win over a temporary one", () => {
  const temporary = structure({
    id: "primary",
    temporary: true,
    candles: { bearishCh: at(1), base: at(2) },
  });
  const confirmed = structure({ candles: { base: at(1) } });

  const keyCandles = collectKeyCandles([temporary, confirmed]);

  expect(describeRoles(keyCandles.get(1))).toBe("Base + (bearishCh)");
  expect(keyCandles.get(2)[0].temporary).toBe(true);

  // The same role, once confirmed, is no longer temporary.
  const settled = collectKeyCandles([
    temporary,
    structure({ candles: { base: at(2) } }),
  ]).get(2);
  expect(settled).toHaveLength(1);
  expect(settled[0]).toMatchObject({
    temporary: false,
    structureIds: ["primary", "a"],
  });
});

it("marks only the closing CH of a Special CHOCH as special", () => {
  const keyCandles = collectKeyCandles([
    structure({
      special: true,
      candles: { bullishCh: at(1), max: at(2), bearishCh: at(3) },
    }),
  ]);

  expect(describeRoles(keyCandles.get(1))).toBe("bullishCh");
  expect(describeRoles(keyCandles.get(3))).toBe("Special bearishCh");
});
