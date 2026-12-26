/**
 * The candles a CHOCH object points to, most important first. When one candle
 * has several roles, the first one decides its colour and its label's side.
 */
export const KEY_CANDLE_ROLES = [
  { key: "bullishCh", color: "#2cc4b8" },
  { key: "bearishCh", color: "#c2185b" },
  { key: "break", label: "Break", color: "#f59e0b" },
  { key: "min", label: "Min", color: "#9b7bea" },
  { key: "max", label: "Max", color: "#9b7bea" },
  { key: "base", label: "Base", color: "#1c5cab" },
].map((role) => ({ label: role.key, ...role }));

/** The same for the candles of a BOS. */
export const BOS_CANDLE_ROLES = [
  { key: "close", label: "Close", color: "#2cc4b8" },
  { key: "update", label: "Update", color: "#f59e0b" },
  { key: "open", label: "Open", color: "#1c5cab" },
  { key: "min", label: "Min", color: "#9b7bea" },
  { key: "max", label: "Max", color: "#9b7bea" },
  { key: "start", label: "Start", color: "#64748b" },
];

const LEVEL_ROLES = ["open", "update", "close"];

/** Labels sit on the side of the price the role is about: a high or a low. */
function sideOf(roleKey, structureType) {
  if (roleKey === "bullishCh" || roleKey === "max") return "above";
  if (roleKey === "bearishCh" || roleKey === "min") return "below";

  // A bearish BOS breaks a low and a bullish one a high.
  if (LEVEL_ROLES.includes(roleKey)) {
    return structureType === "bearish" ? "below" : "above";
  }

  // The move to a level starts on the other side: a high for a bearish BOS.
  // Base is a high in a bearish structure and a low in a bullish one, and
  // Break is the candle that passes it.
  return structureType === "bearish" ? "above" : "below";
}

/**
 * Group the roles of all structures by candle time. A confirmed role always
 * wins over a temporary one on the same candle.
 */
export function collectKeyCandles(structures, allRoles = KEY_CANDLE_ROLES) {
  const keyCandles = new Map();

  for (const [priority, { key, label, color }] of allRoles.entries()) {
    for (const structure of structures) {
      const candle = structure.candles[key];
      if (!candle) continue;

      const roles = keyCandles.get(candle.time) ?? [];
      const known = roles.find((role) => role.key === key);

      // The opening CH of a Special CHOCH belongs to the previous CHOCH.
      const special =
        structure.special && key === `${structure.type}Ch`;

      if (known) {
        known.structureIds.push(structure.id);
        known.special ||= special;
        if (known.temporary && !structure.temporary) {
          known.temporary = false;
          known.side = sideOf(key, structure.type);
        }
        continue;
      }

      roles.push({
        key,
        label,
        color,
        priority,
        special,
        side: sideOf(key, structure.type),
        temporary: structure.temporary,
        structureIds: [structure.id],
      });
      keyCandles.set(candle.time, roles);
    }
  }

  for (const roles of keyCandles.values()) {
    roles.sort(
      (a, b) => a.temporary - b.temporary || a.priority - b.priority
    );
  }

  return keyCandles;
}

/** "Special bearishCh + Break"; temporary roles are in parentheses. */
export function describeRoles(roles) {
  return roles
    .map(({ label, special, temporary }) => {
      const text = special ? `Special ${label}` : label;
      return temporary ? `(${text})` : text;
    })
    .join(" + ");
}

/** Mix a hex colour with the white background; 1 keeps it, 0 gives white. */
export function fade(hex, strength) {
  const channels = [1, 3, 5].map((start) => {
    const value = parseInt(hex.slice(start, start + 2), 16);
    return Math.round(255 - (255 - value) * strength);
  });

  return `rgb(${channels.join(", ")})`;
}
