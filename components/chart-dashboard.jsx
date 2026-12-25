"use client";

import { useMemo, useState } from "react";

import BosTable from "@/components/bos-table";
import CandleChart from "@/components/candle-chart";
import ChochSidebar from "@/components/choch-sidebar";
import useChartData from "@/hooks/use-chart-data";
import {
  BOS_CANDLE_ROLES,
  KEY_CANDLE_ROLES,
  collectKeyCandles,
} from "@/utils/key-candles";
import { TIMEFRAME_SECONDS } from "@/utils/timeframes";

// Older candles loaded beyond a selected CHOCH, so it is not at the very edge.
const CONTEXT_CANDLES = 200;

const TIMEFRAMES = [
  { name: "minute", label: "۱ دقیقه", title: "یک‌دقیقه‌ای" },
  { name: "quarter", label: "۱۵ دقیقه", title: "پانزده‌دقیقه‌ای" },
];

const LAYERS = [
  { name: "choch", label: "CHOCH" },
  { name: "bos", label: "BOS" },
];
const NO_KEY_CANDLES = new Map();
const NO_BOS = [];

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
  const [timeframe, setTimeframe] = useState("minute");

  // The key gives each timeframe its own data, selection and zoom.
  return (
    <TimeframeDashboard
      key={timeframe}
      timeframe={timeframe}
      onTimeframeChange={setTimeframe}
    />
  );
}

function TimeframeDashboard({ timeframe, onTimeframeChange }) {
  const {
    candles,
    chochs,
    early,
    temporary,
    minutes,
    bos,
    levels,
    status,
    error,
    loadOlder,
    update,
  } = useChartData(timeframe);
  const [selectedId, setSelectedId] = useState(null);
  const [focus, setFocus] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [tableOpen, setTableOpen] = useState(false);
  const [hiddenLayers, setHiddenLayers] = useState([]);
  // BOSs exist on M1 only.
  const layers = timeframe === "minute" ? LAYERS : LAYERS.slice(0, 1);

  const keyCandles = useMemo(
    () => collectKeyCandles([...chochs, ...early, ...temporary]),
    [chochs, early, temporary]
  );
  // On M15, the minutes after the last closed candle follow it.
  const shownCandles = useMemo(
    () => [
      ...candles,
      ...minutes.filter(({ time }) => time > (candles.at(-1)?.time ?? 0)),
    ],
    [candles, minutes]
  );
  const selected = [...temporary, ...early, ...chochs, ...bos].find(
    (structure) => structure.id === selectedId
  );
  const selectedBos = bos.find(({ id }) => id === selectedId);
  const bosCandles = useMemo(
    () =>
      selectedBos
        ? collectKeyCandles([selectedBos], BOS_CANDLE_ROLES)
        : NO_KEY_CANDLES,
    [selectedBos]
  );
  // A selection shows its own layer alone, also when that layer is hidden.
  const isShown = (layer) =>
    selected
      ? layer === (selectedBos ? "bos" : "choch")
      : !hiddenLayers.includes(layer);

  function toggleLayer(name) {
    setSelectedId(null);
    setHiddenLayers((current) =>
      current.includes(name)
        ? current.filter((hidden) => hidden !== name)
        : [...current, name]
    );
  }

  async function selectStructure(structure) {
    setSidebarOpen(false);

    if (structure.id === selectedId) {
      setSelectedId(null);
      return;
    }

    setSelectedId(structure.id);

    const times = Object.values(structure.candles).map((candle) => candle.time);
    const from = Math.min(...times);

    await loadOlder(from - CONTEXT_CANDLES * TIMEFRAME_SECONDS[timeframe]);
    setFocus({ from, to: Math.max(...times) });
  }

  function selectBos(one) {
    // On a phone the table covers most of the chart.
    if (one.id !== selectedId && !matchMedia("(min-width: 1024px)").matches) {
      setTableOpen(false);
    }
    return selectStructure(one);
  }

  const busy = status !== "ready";
  const { title } = TIMEFRAMES.find(({ name }) => name === timeframe);

  return (
    <div className="flex h-dvh overflow-hidden bg-slate-50">
      <ChochSidebar
        title={`CHOCHهای ${title}`}
        chochs={chochs}
        early={early}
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
            چارت {title}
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
              {status === "updating" ? "در حال تشخیص…" : "تشخیص"}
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
            <div
              role="group"
              aria-label="تایم‌فریم"
              className="flex rounded-lg bg-slate-100 p-0.5"
            >
              {TIMEFRAMES.map(({ name, label }) => (
                <button
                  key={name}
                  type="button"
                  aria-pressed={name === timeframe}
                  disabled={status === "updating"}
                  onClick={() => onTimeframeChange(name)}
                  className={`h-9 rounded-md px-3 font-semibold disabled:opacity-50 ${
                    name === timeframe
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-500"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {layers.length > 1 && (
              <div role="group" aria-label="نمایش روی چارت" className="flex gap-1">
                {layers.map(({ name, label }) => (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={!hiddenLayers.includes(name)}
                    onClick={() => toggleLayer(name)}
                    className={`h-9 rounded-md border px-3 font-semibold ${
                      hiddenLayers.includes(name)
                        ? "border-slate-200 text-slate-400 line-through"
                        : "border-slate-900 text-slate-900"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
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
            {minutes.length > 0 && (
              <span className="text-slate-500">
                {minutes.length.toLocaleString("fa-IR")} کندل آخر: یک‌دقیقه‌ای
              </span>
            )}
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
              candles={shownCandles}
              keyCandles={isShown("choch") ? keyCandles : bosCandles}
              selectedId={selected?.id ?? null}
              bos={isShown("bos") ? bos : NO_BOS}
              levels={isShown("bos") ? levels : NO_BOS}
              selectedBosId={selectedBos?.id ?? null}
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

        {layers.length > 1 && (
          <BosTable
            bos={bos}
            selectedId={selectedBos?.id ?? null}
            onSelect={selectBos}
            open={tableOpen}
            onToggle={() => setTableOpen((current) => !current)}
          />
        )}
      </div>
    </div>
  );
}
