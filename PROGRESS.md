# Progress

## Current stage

Implementing minute-timeframe CHOCH detection in the JavaScript Next.js project.

## Confirmed decisions

- Repository: `mohamadpersboy/master`
- Working branch: `setup/nextjs-javascript-stack`
- Keep the project in JavaScript; do not migrate to TypeScript without approval.
- `detectChoChs` returns detected CHOCH objects; persistence is handled by the API route, not by the detector.
- `chochDetector` returns detected CHOCH objects; it does not persist final CHOCH records. The API route persists returned records.
- Primary, Secondary, and Special CHOCH detection use the approved rules from the project conversation.
- Bearish and Bullish flows are mirrored: Base/Break/Min/Max and CH event detection use High/Low inversions.
- Min/Max selection uses the strict index range: `base.index < candle.index < break.index`.
- Bearish `breakMin` is checked when `break.low < min.low`; Bullish `breakMax` is checked when `break.high > max.high`.
- The 12 five-second candles are passed only for the latest live M1 candle; earlier M1 candles receive an empty array. The detector uses the supplied array as-is and never fetches or slices it.
- When the supplied five-second array is empty, assume Min/Max is broken before Break. When both events occur in one five-second candle, assume Break occurred first.
- Secondary breakMin/breakMax uses exactly the same event-order rules as Primary. A completed Secondary CHOCH is returned before resetting its state; otherwise its completed structure is transferred to Primary.
- Special CHOCH checks the latest persisted MinuteChoch and returns an object to the API route; it does not write directly to MinuteChoch.

## Latest change

- Renamed the detector function to `chochDetector` and updated its call site.
- Kept the fourth `fiveSecondCandles` parameter and documented that it comes from the caller's in-memory snapshot, not a database query.
- Commit: `db8d988d2ec7daca017b37b8f243ef5109c5d62a`

## Verification

- GitHub write completed on `setup/nextjs-javascript-stack`.
- Runtime, lint, and automated tests have not been run in this environment.
