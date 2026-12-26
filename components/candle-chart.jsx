"use client";

import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  createChart,
} from "lightweight-charts";
import {
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from "react";

import BosLines from "@/components/bos-lines";
import KeyCandleLabels from "@/components/key-candle-labels";
import { describeRoles, fade } from "@/utils/key-candles";
import { TEHRAN_OFFSET_SECONDS, formatTehranTime } from "@/utils/tehran-time";

const UP_COLOR = "#15803d";
const DOWN_COLOR = "#dc2626";
const TEMPORARY_STRENGTH = 0.4;
const UNSELECTED_STRENGTH = 0.25;
const LOAD_OLDER_THRESHOLD = 100;
const POPUP_WIDTH = 208;

// The library labels its time axis in UTC. Shifting the times makes both the
// labels and the day boundaries fall on Tehran time.
const toChartTime = (time) => time + TEHRAN_OFFSET_SECONDS;
const fromChartTime = (time) => time - TEHRAN_OFFSET_SECONDS;

const describeIndex = ({ index, minute }) =>
  minute ? `${index} (M1)` : index;

const ZONES = [
  { key: "fvg", name: "FVG", color: "#0284c7" },
  { key: "ob", name: "OB", color: "#b45309" },
];

const isRising = (candle) => candle.close >= candle.open;

export default function CandleChart({
  candles,
  keyCandles,
  selectedId,
  bos,
  levels,
  showFvg,
  showOb,
  selectedBosId,
  focus,
  onNeedOlder,
}) {
  const containerRef = useRef(null);
  const chartRef = useRef(null);
  const [popup, setPopup] = useState(null);

  const candlesByTime = useMemo(
    () => new Map(candles.map((candle) => [candle.time, candle])),
    [candles]
  );

  const showPopup = useEffectEvent(({ time, point }) => {
    if (time === undefined || !point || !candlesByTime.has(fromChartTime(time))) {
      setPopup(null);
      return;
    }

    setPopup({
      time: fromChartTime(time),
      x: point.x,
      y: point.y,
      width: containerRef.current.clientWidth,
      height: containerRef.current.clientHeight,
    });
  });

  const handleRangeChange = useEffectEvent((range) => {
    // The candles moved from under the popup.
    setPopup(null);

    if (range && candles.length > 0 && range.from < LOAD_OLDER_THRESHOLD) {
      onNeedOlder();
    }
  });

  useEffect(() => {
    const { fontFamily } = getComputedStyle(containerRef.current);
    const chart = createChart(containerRef.current, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: "#ffffff" },
        textColor: "#475569",
        fontFamily,
      },
      grid: {
        vertLines: { color: "#f1f5f9" },
        horzLines: { color: "#f1f5f9" },
      },
      crosshair: { mode: CrosshairMode.Normal },
      // A vertical swipe scrolls the page to the table below the chart.
      handleScroll: { vertTouchDrag: false },
      rightPriceScale: {
        borderColor: "#e2e8f0",
        // Room for the labels above and below the candles.
        scaleMargins: { top: 0.22, bottom: 0.22 },
      },
      timeScale: {
        borderColor: "#e2e8f0",
        timeVisible: true,
        secondsVisible: false,
        barSpacing: 10,
        minBarSpacing: 0.5,
        rightOffset: 4,
      },
      localization: {
        locale: "en-US",
        timeFormatter: (time) => formatTehranTime(fromChartTime(time)),
      },
    });
    const series = chart.addSeries(CandlestickSeries, {
      upColor: "#ffffff",
      downColor: "#ffffff",
      borderUpColor: UP_COLOR,
      borderDownColor: DOWN_COLOR,
      wickUpColor: UP_COLOR,
      wickDownColor: DOWN_COLOR,
      // These would take the fill of the last candle, which is white.
      priceFormat: {
        type: "custom",
        // Currency pairs differ in the fifth decimal.
        minMove: 0.00001,
        formatter: (price) => price.toFixed(price < 100 ? 5 : 2),
      },
      lastValueVisible: false,
      priceLineVisible: false,
    });
    const labels = new KeyCandleLabels(fontFamily);
    const bosLines = new BosLines(fontFamily);

    series.attachPrimitive(bosLines);
    series.attachPrimitive(labels);
    chart.subscribeCrosshairMove((event) => showPopup(event));
    chart.subscribeClick((event) => showPopup(event));
    chart
      .timeScale()
      .subscribeVisibleLogicalRangeChange((range) => handleRangeChange(range));

    chartRef.current = { chart, series, labels, bosLines };

    return () => {
      chartRef.current = null;
      chart.remove();
    };
  }, []);

  useEffect(() => {
    const { series, labels } = chartRef.current;
    const nextLabels = [];

    const data = candles.map((candle) => {
      const allRoles = keyCandles.get(candle.time);
      const selectedRoles = allRoles?.filter((role) =>
        role.structureIds.includes(selectedId)
      );
      const roles = selectedId === null ? allRoles : selectedRoles;
      const dimmed = selectedId !== null && !roles?.length;
      const outline = isRising(candle) ? UP_COLOR : DOWN_COLOR;
      const edge = dimmed ? fade(outline, UNSELECTED_STRENGTH) : outline;
      let fill = "#ffffff";

      if (roles?.length) {
        const [main] = roles;
        fill = main.temporary
          ? fade(main.color, TEMPORARY_STRENGTH)
          : main.color;
        nextLabels.push({
          time: toChartTime(candle.time),
          side: main.side,
          text: describeRoles(roles),
          color: fill,
          textColor: main.temporary ? "#64748b" : "#0f172a",
          alwaysText: selectedId !== null,
        });
      }

      return {
        time: toChartTime(candle.time),
        open: candle.open,
        high: candle.high,
        low: candle.low,
        close: candle.close,
        color: fill,
        borderColor: edge,
        wickColor: edge,
      };
    });

    series.setData(data);
    labels.setLabels(nextLabels);
  }, [candles, keyCandles, selectedId]);

  useEffect(() => {
    const shownZones = { fvg: showFvg, ob: showOb };
    const colorOf = ({ type }) => (type === "bullish" ? UP_COLOR : DOWN_COLOR);
    const lines = bos
      .filter(({ id }) => selectedBosId === null || id === selectedBosId)
      .map((one) => ({
        from: toChartTime(one.from.time),
        to: toChartTime(one.candles.close.time),
        // Where the level stood before a wick moved it.
        origin: {
          time: toChartTime(one.candles.open.time),
          price: one.candles.open.price,
        },
        price: one.price,
        color: colorOf(one),
        text: "BOS",
        dashed: false,
        // The 50% belongs to one move, so it is drawn for one BOS at a time.
        percents50: selectedBosId === null ? null : one.percents50,
        start: one.candles.start && {
          time: toChartTime(one.candles.start.time),
          price: one.candles.start.price,
        },
        zones: ZONES.filter(
          ({ key }) => one.candles[key] && shownZones[key]
        ).map(({ key, name, color }, _position, shown) => ({
          ...one.candles[key],
          time: toChartTime(one.candles[key].time),
          name,
          color,
          named: selectedBosId !== null,
          // The names go outwards, off the other box.
          nameBelow: shown.some(
            (other) => one.candles[other.key].high > one.candles[key].high
          ),
        })),
      }));
    // The current levels run on until a candle closes beyond them.
    const openLines =
      selectedBosId === null
        ? levels.map((level) => ({
            from: toChartTime(level.from.time),
            to: null,
            price: level.price,
            color: colorOf(level),
            text: "BOS?",
            dashed: true,
          }))
        : [];

    chartRef.current.bosLines.setLines([...lines, ...openLines]);
  }, [bos, levels, showFvg, showOb, selectedBosId]);

  const showFocus = useEffectEvent(() => {
    const timeScale = chartRef.current.chart.timeScale();

    if (!focus.from) {
      timeScale.scrollToRealTime();
      return;
    }

    const first = candles.findIndex((candle) => candle.time >= focus.from);
    const last = candles.findLastIndex((candle) => candle.time <= focus.to);
    const padding = Math.max(10, (40 - (last - first)) / 2);

    timeScale.setVisibleLogicalRange({
      from: first - padding,
      to: last + padding,
    });
  });

  useEffect(() => {
    if (focus) showFocus();
  }, [focus]);

  const active = candlesByTime.get(popup?.time) ?? candles.at(-1);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <CandleSummary candle={active} />
      <div dir="ltr" className="relative min-h-0 flex-1">
        <div ref={containerRef} className="absolute inset-0" data-testid="chart" />
        {popup && candlesByTime.has(popup.time) && (
          <CandlePopup
            candle={candlesByTime.get(popup.time)}
            roles={keyCandles.get(popup.time)}
            position={popup}
          />
        )}
      </div>
    </div>
  );
}

function CandleSummary({ candle }) {
  if (!candle) return <div className="h-9 shrink-0" />;

  const valueColor = isRising(candle) ? "text-green-700" : "text-red-600";

  return (
    <dl
      dir="ltr"
      data-testid="summary"
      className="flex min-h-9 shrink-0 flex-wrap items-center gap-x-3 gap-y-0.5 border-b border-slate-100 px-3 py-1.5 text-xs tabular-nums"
    >
      <SummaryItem name="Index" value={describeIndex(candle)} />
      <SummaryItem name="O" value={candle.open} className={valueColor} />
      <SummaryItem name="H" value={candle.high} className={valueColor} />
      <SummaryItem name="L" value={candle.low} className={valueColor} />
      <SummaryItem name="C" value={candle.close} className={valueColor} />
      <SummaryItem name="Time" value={formatTehranTime(candle.time)} />
    </dl>
  );
}

function SummaryItem({ name, value, className = "text-slate-900" }) {
  return (
    <div className="flex gap-1">
      <dt className="text-slate-500">{name}</dt>
      <dd className={`font-semibold ${className}`}>{value}</dd>
    </div>
  );
}

function CandlePopup({ candle, roles, position }) {
  const { x, y, width, height } = position;
  // Keep the popup inside the chart and away from the pointer.
  const style = {
    width: POPUP_WIDTH,
    ...(x > width / 2 ? { right: width - x + 16 } : { left: x + 16 }),
    ...(y > height / 2 ? { bottom: height - y + 16 } : { top: y + 16 }),
  };
  const rows = [
    ["Index", describeIndex(candle)],
    ["Open", candle.open],
    ["High", candle.high],
    ["Low", candle.low],
    ["Close", candle.close],
    ["Time", formatTehranTime(candle.time)],
  ];

  return (
    <div
      style={style}
      data-testid="popup"
      className="pointer-events-none absolute z-10 rounded-lg border border-slate-200 bg-white/95 p-3 text-xs shadow-lg"
    >
      <dl className="space-y-1 tabular-nums">
        {rows.map(([name, value]) => (
          <div key={name} className="flex justify-between gap-3">
            <dt className="text-slate-500">{name}</dt>
            <dd className="font-semibold text-slate-900">{value}</dd>
          </div>
        ))}
      </dl>
      {roles && (
        <ul className="mt-2 space-y-1 border-t border-slate-100 pt-2">
          {roles.map((role) => (
            <li key={role.key} className="flex items-center gap-2">
              <span
                className="size-2.5 shrink-0 rounded-sm"
                style={{
                  backgroundColor: role.temporary
                    ? fade(role.color, TEMPORARY_STRENGTH)
                    : role.color,
                }}
              />
              <span className="font-semibold text-slate-900">
                {describeRoles([role])}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
