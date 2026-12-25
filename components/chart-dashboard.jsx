"use client";

import { useMemo, useState } from "react";

import CandleChart from "@/components/candle-chart";
import ChochSidebar from "@/components/choch-sidebar";
import useChartData from "@/hooks/use-chart-data";
import { KEY_CANDLE_ROLES, collectKeyCandles } from "@/utils/key-candles";

// Older candles loaded beyond a selected CHOCH, so it is not at the very edge.
const CONTEXT_SECONDS = 200 * 60;

const LEGEND = [
  ["Base", "base"],
  ["Break", "break"],
  ["Min / Max", "min"],
  ["bullishCh", "bullishCh"],
  ["bearishCh", "bearishCh"],
].map(([label, key]) => ({
  label,
  color: KEY_CANDLE_ROLES.find((role) => role.key === key).color,
}));

export default function ChartDashboard() {
  const { candles, chochs, temporary, status, error, loadOlder, update } =
    useChartData();
  const [selectedId, setSelectedId] = useState(null);
  const [focus, setFocus] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const keyCandles = useMemo(
    () => collectKeyCandles([...chochs, ...temporary]),
    [chochs, temporary]
  );
  const selected = [...temporary, ...chochs].find(
    (structure) => structure.id === selectedId
  );

  async function selectStructure(structure) {
    setSidebarOpen(false);

    if (structure.id === selectedId) {
      setSelectedId(null);
      return;
    }

    setSelectedId(structure.id);

    const times = Object.values(structure.candles).map((candle) => candle.time);
    const from = Math.min(...times);

    await loadOlder(from - CONTEXT_SECONDS);
    setFocus({ from, to: Math.max(...times) });
  }

  const busy = status !== "ready";

  return (
    <div className="flex h-dvh overflow-hidden bg-slate-50">
      <ChochSidebar
        chochs={chochs}
        temporary={temporary}
        selectedId={selected?.id ?? null}
        onSelect={selectStructure}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-2 border-b border-slate-200 bg-white px-3 sm:px-4">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="h-10 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 lg:hidden"
          >
            CHOCHها
          </button>
          <h1 className="truncate text-sm font-bold text-slate-900 sm:text-base">
            چارت یک‌دقیقه‌ای
          </h1>
          <div className="mr-auto flex gap-2">
            <button
              type="button"
              onClick={() => setFocus({})}
              className="h-10 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              آخرین کندل
            </button>
            <button
              type="button"
              onClick={update}
              disabled={busy}
              className="h-10 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-50"
            >
              {status === "updating" ? "در حال دریافت…" : "به‌روزرسانی"}
            </button>
          </div>
        </header>

        {error && (
          <p
            role="alert"
            className="border-b border-red-200 bg-red-50 px-4 py-2 text-xs text-red-700"
          >
            خطا: <bdi>{error}</bdi>
          </p>
        )}

        <main className="flex min-h-0 flex-1 flex-col bg-white lg:m-3 lg:rounded-xl lg:border lg:border-slate-200">
          <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-slate-100 px-3 py-2 text-xs text-slate-700">
            {LEGEND.map(({ label, color }) => (
              <span key={label} className="flex items-center gap-1.5">
                <span
                  className="size-2.5 rounded-sm"
                  style={{ backgroundColor: color }}
                />
                {label}
              </span>
            ))}
            <span className="text-slate-500">کم‌رنگ و در پرانتز: موقت</span>
            {selected && (
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="mr-auto rounded-md border border-slate-300 px-2 py-1 font-semibold"
              >
                نمایش همه
              </button>
            )}
          </div>

          <div className="relative flex min-h-0 flex-1 flex-col">
            <CandleChart
              candles={candles}
              keyCandles={keyCandles}
              selectedId={selected?.id ?? null}
              focus={focus}
              onNeedOlder={loadOlder}
            />
            {candles.length === 0 && !error && (
              <p className="absolute inset-0 z-10 flex items-center justify-center bg-white text-sm text-slate-500">
                {status === "loading"
                  ? "در حال خواندن کندل‌ها…"
                  : "هنوز کندلی ذخیره نشده است."}
              </p>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
