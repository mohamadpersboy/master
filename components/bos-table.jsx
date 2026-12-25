import { useMemo, useState } from "react";

import {
  BOS_COLUMNS,
  filterBos,
  formatPrice,
  sortBos,
} from "@/utils/bos-table";
import { formatTehranTime } from "@/utils/tehran-time";

const PAGE_SIZE = 20;

const YES_NO = [
  { label: "بله", value: true },
  { label: "خیر", value: false },
];
const FILTERS = [
  {
    key: "type",
    label: "جهت",
    options: [
      { label: "صعودی", value: "bullish" },
      { label: "نزولی", value: "bearish" },
    ],
  },
  { key: "standard", label: "Standard", options: YES_NO },
  { key: "return", label: "Return", options: YES_NO },
  { key: "isMatched", label: "هم‌جهت ۱۵د", options: YES_NO },
];

const toPersian = (number) => number.toLocaleString("fa-IR");

/** Every BOS with all its details, below the chart. */
export default function BosTable({ bos, selectedId, onSelect, open, onToggle }) {
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState({});
  const [sort, setSort] = useState({ key: "index", descending: true });
  const [page, setPage] = useState(0);

  const rows = useMemo(
    () => sortBos(filterBos(bos, { query, filters }), sort),
    [bos, query, filters, sort]
  );
  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const shownPage = Math.min(page, pageCount - 1);
  const shownRows = rows.slice(
    shownPage * PAGE_SIZE,
    (shownPage + 1) * PAGE_SIZE
  );

  function changeFilter({ key, options }, position) {
    setPage(0);
    setFilters(({ [key]: _removed, ...others }) =>
      position === "" ? others : { ...others, [key]: options[position].value }
    );
  }

  function changeSort(key) {
    setPage(0);
    setSort((current) => ({
      key,
      descending: current.key === key ? !current.descending : true,
    }));
  }

  return (
    <section
      aria-label="جدول BOS"
      className="flex shrink-0 flex-col border-t border-slate-200 bg-white lg:mx-3 lg:mb-3 lg:rounded-xl lg:border"
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="flex h-11 shrink-0 items-center gap-2 px-4 text-sm font-bold text-slate-900"
      >
        جدول BOS
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
          {rows.length === bos.length
            ? toPersian(bos.length)
            : `${toPersian(rows.length)} از ${toPersian(bos.length)}`}
        </span>
        <span className="mr-auto text-xs font-semibold text-slate-500">
          {open ? "بستن ▼" : "باز کردن ▲"}
        </span>
      </button>

      {open && (
        <div className="flex h-[60dvh] flex-col lg:h-80">
          <div className="grid shrink-0 grid-cols-2 gap-2 px-3 pb-2 lg:flex">
            <input
              type="search"
              aria-label="جستجو در BOSها"
              placeholder="جستجو: شماره، قیمت، تاریخ…"
              value={query}
              onChange={(event) => {
                setPage(0);
                setQuery(event.target.value);
              }}
              // Below 16px, phones zoom the page in when the field is focused.
              className="col-span-2 h-10 rounded-lg border border-slate-300 px-3 text-base lg:w-72 lg:text-sm"
            />
            {FILTERS.map((filter) => (
              <select
                key={filter.key}
                aria-label={filter.label}
                value={
                  filter.key in filters
                    ? filter.options.findIndex(
                        ({ value }) => value === filters[filter.key]
                      )
                    : ""
                }
                onChange={(event) => changeFilter(filter, event.target.value)}
                className={`h-9 min-w-0 rounded-lg border bg-white px-2 text-xs font-semibold lg:h-10 ${
                  filter.key in filters
                    ? "border-slate-900 text-slate-900"
                    : "border-slate-300 text-slate-600"
                }`}
              >
                <option value="">{filter.label}: همه</option>
                {filter.options.map(({ label }, position) => (
                  <option key={label} value={position}>
                    {filter.label}: {label}
                  </option>
                ))}
              </select>
            ))}
          </div>

          {/* The key scrolls each page from its top. */}
          <div
            key={shownPage}
            className="min-h-0 flex-1 overflow-auto border-y border-slate-200"
          >
            <table className="w-full border-separate border-spacing-0 whitespace-nowrap text-right text-xs tabular-nums">
              <thead>
                <tr>
                  {BOS_COLUMNS.map(({ key, label }, position) => (
                    <th
                      key={key}
                      aria-sort={
                        sort.key !== key
                          ? "none"
                          : sort.descending
                            ? "descending"
                            : "ascending"
                      }
                      className={`sticky top-0 border-b border-slate-200 bg-slate-50 p-0 ${
                        position === 0 ? "right-0 z-20" : "z-10"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => changeSort(key)}
                        className="h-9 w-full px-3 text-right font-semibold text-slate-600"
                      >
                        {label}
                        {sort.key === key && (sort.descending ? " ↓" : " ↑")}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shownRows.map((one) => (
                  <BosRow
                    key={one.id}
                    bos={one}
                    selected={one.id === selectedId}
                    onSelect={onSelect}
                  />
                ))}
              </tbody>
            </table>
            {rows.length === 0 && (
              <p className="px-4 py-6 text-center text-xs text-slate-500">
                {bos.length === 0
                  ? "هنوز BOSی ثبت نشده است."
                  : "BOSی با این جستجو پیدا نشد."}
              </p>
            )}
          </div>

          <div className="flex h-12 shrink-0 items-center justify-center gap-3 text-xs font-semibold text-slate-700">
            <PageButton
              label="قبلی"
              disabled={shownPage === 0}
              onClick={() => setPage(shownPage - 1)}
            />
            <span>
              صفحه {toPersian(shownPage + 1)} از {toPersian(pageCount)}
            </span>
            <PageButton
              label="بعدی"
              disabled={shownPage === pageCount - 1}
              onClick={() => setPage(shownPage + 1)}
            />
          </div>
        </div>
      )}
    </section>
  );
}

function PageButton({ label, ...props }) {
  return (
    <button
      type="button"
      className="h-9 rounded-lg border border-slate-300 px-4 disabled:opacity-40"
      {...props}
    >
      {label}
    </button>
  );
}

function BosRow({ bos, selected, onSelect }) {
  const background = selected ? "bg-amber-50" : "bg-white";

  return (
    <tr onClick={() => onSelect(bos)} className={`cursor-pointer ${background}`}>
      {BOS_COLUMNS.map((column, position) => (
        <td
          key={column.key}
          className={`border-b border-slate-100 px-3 py-2 ${
            position === 0 ? `sticky right-0 ${background}` : ""
          }`}
        >
          {position === 0 ? (
            // The row's own control, for keyboards and screen readers.
            <button
              type="button"
              aria-pressed={selected}
              dir="ltr"
              className="font-bold text-slate-900"
            >
              #{bos.index}
            </button>
          ) : (
            <BosCell bos={bos} column={column} />
          )}
        </td>
      ))}
    </tr>
  );
}

function BosCell({ bos, column }) {
  if (column.candle) {
    const candle = bos.candles[column.candle];
    if (!candle) return <Empty />;

    return (
      <span dir="ltr" className="inline-block">
        {formatTehranTime(candle.time)}
        <span className="block text-slate-500">#{candle.index}</span>
      </span>
    );
  }

  const value = column.value(bos);

  if (value === null) return <Empty />;
  if (typeof value === "number") return <span dir="ltr">{formatPrice(value)}</span>;
  if (typeof value === "boolean") {
    return value ? (
      <span className="font-semibold text-slate-900">✓ بله</span>
    ) : (
      <span className="text-slate-400">خیر</span>
    );
  }

  return value === "bullish" ? (
    <span className="font-bold text-green-700">▲ صعودی</span>
  ) : (
    <span className="font-bold text-red-600">▼ نزولی</span>
  );
}

function Empty() {
  return <span className="text-slate-400">—</span>;
}
