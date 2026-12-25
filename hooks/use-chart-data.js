"use client";

import axios from "axios";
import { useCallback, useEffect, useRef, useState } from "react";

import { TIMEFRAME_SECONDS } from "@/utils/timeframes";

const PAGE_SIZE = 1000;
const MAX_PAGE_SIZE = 5000;
// Off while the CHOCHs of the stored candles are being reviewed (decision,
// 2026-12-25): updating then only runs the detection.
const FETCH_NEW_CANDLES = false;

function readError(error) {
  return error.response?.data?.message || error.message;
}

async function fetchCandles(params) {
  const { data } = await axios.get("/api/chart/candles", { params });
  return data;
}

async function fetchStructures(timeframe) {
  const [{ data }, bosResponse] = await Promise.all([
    axios.get("/api/chart/chochs", { params: { timeframe } }),
    // BOSs exist on M1 only.
    timeframe === "minute" ? axios.get("/api/chart/bos") : null,
  ]);
  const { chochs, early, temporary, minutes } = data;
  const { bos, levels } = bosResponse?.data ?? { bos: [], levels: [] };
  return { chochs, early, temporary, minutes, bos, levels };
}

/**
 * Candles, CHOCHs and BOSs shown on the chart. Candles are loaded in pages from the
 * newest backwards, so opening the chart does not wait for the whole history.
 * The timeframe must stay the same while the component is mounted.
 */
export default function useChartData(timeframe) {
  const [data, setData] = useState({
    candles: [],
    chochs: [],
    early: [],
    temporary: [],
    minutes: [],
    bos: [],
    levels: [],
  });
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState(null);

  // The loaders read these between renders, while several pages are fetched.
  const candlesRef = useRef([]);
  const hasMoreRef = useRef(false);
  const loadingOlderRef = useRef(null);

  const showCandles = useCallback((candles) => {
    candlesRef.current = candles;
    setData((current) => ({ ...current, candles }));
  }, []);

  useEffect(() => {
    let active = true;

    Promise.all([
      fetchCandles({ timeframe, limit: PAGE_SIZE }),
      fetchStructures(timeframe),
    ])
      .then(([page, structures]) => {
        if (!active) return;
        hasMoreRef.current = page.hasMore;
        candlesRef.current = page.candles;
        setData({ candles: page.candles, ...structures });
        setStatus("ready");
      })
      .catch((failure) => {
        if (!active) return;
        setError(readError(failure));
        setStatus("ready");
      });

    return () => {
      active = false;
    };
  }, [timeframe]);

  /** Load older candles: one page, or as many as it takes to reach a time. */
  const loadOlder = useCallback(
    async (untilTime = null) => {
      // A page already on its way must land first, or it would load twice.
      while (loadingOlderRef.current) {
        await loadingOlderRef.current;
        if (untilTime === null) return;
      }

      const oldest = () => candlesRef.current[0]?.time;
      const load = async () => {
        do {
          const before = oldest();
          if (!hasMoreRef.current || before === undefined) return;
          if (untilTime !== null && before <= untilTime) return;

          const missing =
            untilTime === null
              ? 0
              : Math.ceil(
                  (before - untilTime) / TIMEFRAME_SECONDS[timeframe]
                );
          const page = await fetchCandles({
            timeframe,
            before,
            limit: Math.min(Math.max(missing, PAGE_SIZE), MAX_PAGE_SIZE),
          });

          hasMoreRef.current = page.hasMore;
          showCandles([...page.candles, ...candlesRef.current]);
        } while (untilTime !== null);
      };

      loadingOlderRef.current = load()
        .then(() => setError(null))
        .catch((failure) => setError(readError(failure)))
        .finally(() => {
          loadingOlderRef.current = null;
        });
      await loadingOlderRef.current;
    },
    [showCandles, timeframe]
  );

  /**
   * Fetch new candles from Faraz, detect the CHOCHs of every timeframe and the
   * BOSs, then show them. Without Faraz, the stored candles are still checked.
   */
  const update = useCallback(async () => {
    setStatus("updating");
    setError(null);

    try {
      if (FETCH_NEW_CANDLES) {
        await axios
          .post("/api/candles/update")
          .catch((failure) => setError(readError(failure)));
      }
      await axios.post("/api/chochs/minute/update");
      await axios.post("/api/chochs/quarter/update");
      await axios.post("/api/bos/update");

      let hasNewer = true;
      while (hasNewer) {
        const page = await fetchCandles({
          timeframe,
          after: candlesRef.current.at(-1)?.time,
          limit: MAX_PAGE_SIZE,
        });
        showCandles([...candlesRef.current, ...page.candles]);
        hasNewer = page.hasMore;
      }

      const structures = await fetchStructures(timeframe);
      setData((current) => ({ ...current, ...structures }));
    } catch (failure) {
      setError(readError(failure));
    } finally {
      setStatus("ready");
    }
  }, [showCandles, timeframe]);

  return { ...data, status, error, loadOlder, update };
}
