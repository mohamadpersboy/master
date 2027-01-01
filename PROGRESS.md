# Progress

## Current stage

CHOCH detection on M1 and M15 candles, reviewed on the chart with the stored candles, and BOS detection on M1 candles with the FVG and the OB of each BOS, waiting for that review.

## Confirmed decisions

- Repository: `mohamadpersboy/master`
- Working branch: `setup/nextjs-javascript-stack`
- Keep the project in JavaScript; do not migrate to TypeScript without approval.
- `detectChoChs` returns detected CHOCH objects; persistence is handled by the API route, not by the detector.
- `chochDetector` returns detected CHOCH objects; it does not persist final CHOCH records. The API route persists returned records.
- Primary, Secondary, and Special CHOCH detection use the approved rules from the project conversation.
- Bearish and Bullish flows are mirrored: Base/Break/Min/Max and CH event detection use High/Low inversions. Base pivots are strict: previous High > current High for Bearish; previous Low < current Low for Bullish.
- The candle that completes a CHOCH is never the next Base: the search starts from the candle after it (decision, 2026-12-25). In the same way, Secondary is followed only once Primary has Base, Break and Min/Max, and its Base must come after the Primary Break. One candle has one role, except Break and Min/Max: Break can also be Min/Max or the CH, and a CH can also be the Min/Max of the next Special CHOCH (decision, 2027-01-01).
- The Min/Max between Base and Break uses the strict index range `base.index < candle.index < break.index`.
- The Min/Max after Break is searched from the Break candle itself up to the candle before the CH, and that of a Special CHOCH from the last CH candle itself (decision, 2027-01-01). When Break is also the CH, it is that Min/Max too.
- Bearish `breakMin` is checked when `break.low < min.low`; Bullish `breakMax` is checked when `break.high > max.high`.
- The 12 five-second candles belong to the latest closed M1 candle and are passed only for it; earlier M1 candles receive an empty array, because Faraz does not return old five-second candles.
- Faraz returns every candle from `from` until now, so five-second candles are requested with `from` set to the opening time of the latest closed minute, and only the candles inside that minute are kept. The detector matches them to the M1 candle by time and never fetches.
- Those candles are stored in MongoDB (`five-second-candle`) and replaced on every initialize/update, because server memory is not shared between requests on Vercel.
- M15 CHOCHs follow exactly the same rules as M1 and share its code (`choch-detector.js`); `choch-timeframes.js` holds what differs. The order inside an M15 candle is read from its 15 stored M1 candles. This applies to every M15 candle, not only the latest one (decision, 2026-12-25), so detecting again gives the same result.
- When the smaller candles are missing, or cannot settle the order, assume Min/Max is broken before Break. When both events occur in one smaller candle, assume Break occurred first.
- In the smaller candles, touching the Base or Min/Max price exactly counts as breaking it (kept for now by decision, 2026-12-23). On the timeframe's own candles, Break still requires price to go beyond Base.
- Secondary breakMin/breakMax uses exactly the same event-order rules as Primary. A completed Secondary CHOCH is returned before resetting its state; otherwise its completed structure is transferred to Primary.
- Wherever stored candles are deleted or replaced (initialize, clear), all M1 and M15 CHOCHs and the detection state are deleted too, and detection starts again from the first candle; initialize does this itself. Update only adds newly closed candles, so it keeps existing CHOCHs.
- Until the first CHOCH, a bearish and a bullish structure are followed side by side and the first one to complete a CHOCH wins; bearish wins if both do on the same candle (decision, 2026-12-25). A market falling from its first candle would otherwise never break the first Base. Until then nothing is final, so every run starts again from the first candle.
- Raise `CHOCH_RULES_VERSION` in `choch-detector.js` whenever a rule changes: the next update then deletes the saved CHOCHs and detects them all again.
- M15 is continued over the closed M1 candles after its last closed candle (decision, 2026-12-25): at 10:22, the minutes 10:15 to 10:21. They follow the M1 rules but start from a copy of the M15 Primary/Secondary and the last M15 CHOCH, and may form anything, including a new Base. Nothing is saved; when the next M15 candle closes, the M15 detection decides. Until then such a CHOCH is "early". A Base in the minutes is a turn between two minutes: the last M15 candle is not compared with the first minute. There is no continuation before the first M15 CHOCH, or while the detection is behind the stored candles.
- Special CHOCH is checked on every candle until Break is found, also after Base is set. It compares with the latest CHOCH, including one found earlier in the same run, and returns an object; it does not write to the database.

- BOS (`services/bos`, detected on M1 only; rules confirmed 2026-12-25). Written for bearish; bullish is the mirror image:
  - There is a low level and a high level. The first two CHOCHs give the first ones, and only once they are complete.
  - A close below the low level is a BOS. A wick alone moves the level to that wick (`update`).
  - After a BOS, the highest candle between the level and the break becomes the high level.
  - A new low level appears when price comes back 50% of the move, or earlier from the Min of a bullish CHOCH.
  - `standard`: the level was made by the 50%, or price reached the 50% later. `return`: the BOS before it had the other direction; such a BOS is also standard when that one was standard or a return.
  - `isMatched`: same direction as the last confirmed M15 CHOCH whose candle had closed when the BOS closed. Early CHOCHs do not count.
  - The levels and the last checked candle are saved together in `bos_states`. Deleting the CHOCHs of either timeframe deletes the BOSs too. Raise `BOS_RULES_VERSION` when a rule changes.
- FVG (`services/fvg`; rules confirmed 2026-12-26). Each BOS, matched or not, has at most one: the last unused FVG of its range.
  - It is found on M1 candles, not on M15 as in trader-1.0.0, so it is ready as soon as the BOS closes.
  - The range runs from the candle before the level's candle to the candle that closed the BOS. The FVG has the direction of the BOS.
  - Bullish: the middle of three candles is rising and the low of the third is above the high of the first; the gap is between those two. Bearish is the mirror image.
  - It is used when a later candle of the range goes into the gap at all. What price does after the BOS is not looked at.
- OB (`services/ob`; rules confirmed 2026-12-26). Each BOS has at most one: the last unused OB of the same range and M1 candles as its FVG. Written for bullish; bearish is the mirror image:
  - Base is the falling candle with the lowest low. The first close above its high is the Break. A wick alone moves the high to break (`updated`).
  - The zone is the whole Base candle when there was no such wick and the first FVG from the Break on, used or not, begins at or below the Base's high. Otherwise it runs from the Base's open to its low, also when there is no FVG (trader-1.0.0 saved a zone of 0 to 0 then).
  - It is used when a candle after the Break goes into the zone at all, up to the BOS. The next OB is searched after the Break; an OB without a Break does not count.
- The home page is a chart for checking CHOCHs by eye, with a switch between M1 and M15. Candles keep a green/red outline; key candles are filled with the colour of their most important role (CH, Break, Min/Max, Base) and labelled with all of them. Temporary structures are paler and in parentheses; only the current ones exist in the database.
- The chart reads candles in pages (`/api/chart/candles`) and all CHOCHs at once (`/api/chart/chochs`), and shows times in Tehran time. Its button runs the CHOCH update of both timeframes, and also the candle update when that is switched on, until the scheduled runner exists.

## Latest change

- The Min/Max after a Break or CH can now be that candle itself. Before, a Special CHOCH on the candle right after a CH was made one candle late, and a CHOCH right after its Break had no Min/Max. `CHOCH_RULES_VERSION` is 2, so the next update detects all CHOCHs and BOSs again.
- Each BOS now has its last unused OB, drawn as a brown box from its Base to the BOS and listed in the table, with its own button on the chart. `BOS_RULES_VERSION` is 4, so the next detection finds the BOSs again.
- Each BOS now has its last unused FVG, drawn as a blue box from its middle candle to the BOS and listed in the table; a button on the chart hides the boxes. `BOS_RULES_VERSION` is 3, so the next detection finds the BOSs again.
- The BOS table is always open below the chart and the page scrolls to it, so the chart keeps its height (Mohamad, 2026-12-26). A vertical swipe on the chart scrolls the page.
- The 50% of a BOS belongs to the move that made its level, not to the move that broke it. That move's first candle is now saved (`start`) and drawn, which raised `BOS_RULES_VERSION` to 2; the rules did not change.
- The M15 chart shows the M1 BOSs too, on the M15 candles they lie in (Mohamad, 2026-12-26). BOSs are not detected on M15.
- The BOSs moved from the sidebar to a table below the M1 chart: every detail, search over all columns, filters, sorting and pages of 20. The selected BOS shows its Open, Update, Close, Min and Max candles and its 50% level. A level made by a CHOCH or by the end of the move before it has none unless price reaches the 50% later; the table then shows "—".
- Added M1 BOS detection, its API (`/api/bos/update`) and its lines on the M1 chart. Compared with trader-1.0.0: levels no longer come from future CHOCHs, are kept between runs, `standard` can be false, and `isMatched` is really compared.
- Added early M15 CHOCHs from the minutes after the last closed M15 candle (`detect-early-quarter-chochs.js`), computed whenever the M15 chart is read and shown after the M15 candles.
- Detection now starts in both directions; before, it always started bearish and found no M15 CHOCH in a falling market.
- The chart's button only detects CHOCHs on the stored candles for now; no new candles are fetched until those are reviewed (decision, 2026-12-25; `FETCH_NEW_CANDLES` in `use-chart-data.js`). Once fetching is on again, a refusal by Faraz is shown but does not stop the detection. Faraz errors no longer put the session cookies in the server logs.
- Added M15 CHOCH detection, its API (`/api/chochs/quarter`) and the M1/M15 switch on the chart.
- The candle of the last CHOCH can no longer become the next primary Base, and the primary Break can no longer become the secondary Base.
- Added the chart dashboard on the home page.
- Initialize and clear now also delete CHOCHs, and initialize detects them again from the first candle.
- Restored the Special CHOCH check while waiting for Break (present in trader-1.0.0, lost in the rewrite) and made it see CHOCHs found earlier in the same run.
- Candle times are unique in MongoDB, so two overlapping initializations cannot store candles twice.
- Five-second candles are now kept in MongoDB instead of server memory, so CHOCH detection sees them even when another server instance handles the request.
- Fixed five-second candle timing: they came from the minute still in progress but were applied to the latest closed minute, which missed real CHOCHs and created false ones.
- Added automated tests for the break-order rules (`npm test`).

## Earlier changes

- Implemented the M1 Primary Bearish/Bullish detection flow.
- Implemented Secondary detection, including the same corrected `breakMin` / `breakMax` event-order logic as Primary.
- Implemented Special CHOCH detection using the latest persisted `MinuteChoch`, without writing final CHOCH records from the detector.
- Corrected the old ZIP implementation defects: inverted break-order interpretation, Bullish assignment to `min` instead of `max`, and Secondary reset-before-return behavior.
- Reused the caller-provided five-second snapshot without fetching or slicing it in the detector.
- Code commit: `b905a3bd43c0d52018dfef8aabe55d17bede32ed`
- Strict Base pivot correction: `14987ee502e00613252b88e663daa055abaff99d`
- Snapshot handling correction: `e07a891fb8effbea494dde0b4d94bce805dab306`
- Strategy/progress record: `0f098f816128e615e273ced7188074cc6b8fab38`

## Verification

- GitHub files were fetched again after the writes; the service file and progress record are present on `setup/nextjs-javascript-stack`.
- No GitHub Actions push runs or commit status checks were returned for the implementation commit.
- Break-order tests, ESLint and `next build` pass. The tests use made-up candles. On 2026-12-24 live Faraz candles were loaded on the deployed app and detection was run on them locally: 28 CHOCHs in 24 hours, 9 of them Special, with the same result in one run or minute by minute. Faraz returned 8 to 10 five-second candles per minute, so 12 is the maximum, not a fixed count.
