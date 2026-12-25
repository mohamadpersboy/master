import { formatTehranTime } from "@/utils/tehran-time";

const TEMPORARY_NAMES = { primary: "Primary", secondary: "Secondary" };

export default function ChochSidebar({
  title,
  lists,
  list,
  onListChange,
  bos,
  chochs,
  early,
  temporary,
  selectedId,
  onSelect,
  open,
  onClose,
}) {
  return (
    <>
      {open && (
        <button
          type="button"
          aria-label="بستن فهرست"
          onClick={onClose}
          className="fixed inset-0 z-20 bg-slate-900/30 lg:hidden"
        />
      )}
      <aside
        className={`fixed inset-y-0 right-0 z-30 flex w-72 max-w-[85vw] flex-col border-l border-slate-200 bg-white transition-[translate,visibility] lg:visible lg:static lg:z-auto lg:translate-x-0 ${
          open ? "visible translate-x-0" : "invisible translate-x-full"
        }`}
      >
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-slate-200 px-4">
          <h2 className="text-sm font-bold text-slate-900">
            {title}
          </h2>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold tabular-nums text-slate-600">
            {list === "bos" ? bos.length : chochs.length}
          </span>
        </div>

        {lists.length > 1 && (
          <div
            role="group"
            aria-label="فهرست"
            className="m-2 mb-0 flex shrink-0 rounded-lg bg-slate-100 p-0.5"
          >
            {lists.map(({ name, label }) => (
              <button
                key={name}
                type="button"
                aria-pressed={name === list}
                onClick={() => onListChange(name)}
                className={`h-9 flex-1 rounded-md text-xs font-semibold ${
                  name === list
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        {/* The key scrolls each list from its own top. */}
        <div key={list} className="min-h-0 flex-1 overflow-y-auto p-2">
          {list === "bos" ? (
            <Section title="BOSها، از جدید به قدیم">
              {bos.map((one) => (
                <StructureButton
                  key={one.id}
                  structure={one}
                  name={`#${one.index}`}
                  badges={[
                    one.standard ? "Standard" : null,
                    one.return ? "Return" : null,
                    one.isMatched ? "هم‌جهت ۱۵د" : null,
                  ]}
                  selected={one.id === selectedId}
                  onSelect={onSelect}
                />
              ))}
              {bos.length === 0 && (
                <li className="px-3 py-2 text-xs text-slate-500">
                  هنوز BOSی ثبت نشده است.
                </li>
              )}
            </Section>
          ) : (
            <ChochList
              chochs={chochs}
              early={early}
              temporary={temporary}
              selectedId={selectedId}
              onSelect={onSelect}
            />
          )}
        </div>
      </aside>
    </>
  );
}

function ChochList({ chochs, early, temporary, selectedId, onSelect }) {
  return (
    <>
      {temporary.length > 0 && (
        <Section title="در حال شکل‌گیری">
          {temporary.map((structure) => (
            <StructureButton
              key={structure.id}
              structure={structure}
              name={TEMPORARY_NAMES[structure.id]}
              selected={structure.id === selectedId}
              onSelect={onSelect}
            />
          ))}
        </Section>
      )}
      {early.length > 0 && (
        <Section title="زودهنگام، تا بسته شدن کندل ۱۵ دقیقه">
          {early.map((structure) => (
            <StructureButton
              key={structure.id}
              structure={structure}
              name="M1"
              selected={structure.id === selectedId}
              onSelect={onSelect}
            />
          ))}
        </Section>
      )}
      <Section title="قطعی‌شده، از جدید به قدیم">
        {chochs.map((structure) => (
          <StructureButton
            key={structure.id}
            structure={structure}
            name={`#${structure.index}`}
            selected={structure.id === selectedId}
            onSelect={onSelect}
          />
        ))}
        {chochs.length === 0 && (
          <li className="px-3 py-2 text-xs text-slate-500">
            هنوز CHOCHی ثبت نشده است.
          </li>
        )}
      </Section>
    </>
  );
}

function Section({ title, children }) {
  return (
    <section className="mb-3">
      <h3 className="px-3 py-2 text-xs font-semibold text-slate-500">{title}</h3>
      <ul className="space-y-1">{children}</ul>
    </section>
  );
}

function StructureButton({ structure, name, badges = [], selected, onSelect }) {
  const bullish = structure.type === "bullish";
  const lastTime = Math.max(
    ...Object.values(structure.candles).map((candle) => candle.time)
  );

  return (
    <li>
      <button
        type="button"
        aria-pressed={selected}
        onClick={() => onSelect(structure)}
        className={`w-full rounded-lg border px-3 py-2 text-right transition-colors ${
          selected
            ? "border-slate-900 bg-slate-50"
            : "border-transparent hover:bg-slate-50"
        }`}
      >
        <span className="flex items-center gap-2">
          <span
            className={`text-sm font-bold ${
              bullish ? "text-green-700" : "text-red-600"
            }`}
          >
            {bullish ? "▲ صعودی" : "▼ نزولی"}
          </span>
          {structure.special && (
            <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-semibold text-white">
              Special
            </span>
          )}
          <span dir="ltr" className="mr-auto text-xs tabular-nums text-slate-500">
            {name}
          </span>
        </span>
        <span
          dir="ltr"
          className="mt-0.5 block text-right text-xs tabular-nums text-slate-500"
        >
          {formatTehranTime(lastTime)}
        </span>
        {badges.some(Boolean) && (
          <span className="mt-1 flex flex-wrap gap-1">
            {badges.filter(Boolean).map((badge) => (
              <span
                key={badge}
                className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600"
              >
                {badge}
              </span>
            ))}
          </span>
        )}
      </button>
    </li>
  );
}
