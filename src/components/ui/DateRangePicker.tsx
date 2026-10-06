"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { DayPicker, getDefaultClassNames, type DayButtonProps, type DateRange } from "react-day-picker";
import { format, parseISO, startOfMonth, startOfWeek, subMonths } from "date-fns";
import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";

type Range = { from?: string; to?: string };

const fmt = (d: Date) => format(d, "yyyy-MM-dd");
const parse = (s?: string) => {
  if (!s) return undefined;
  const d = parseISO(s);
  return Number.isNaN(d.getTime()) ? undefined : d;
};

const WIDE_QUERY = "(min-width: 640px)";
function subscribeWide(cb: () => void) {
  const mq = window.matchMedia(WIDE_QUERY);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

function CalendarDayButton({ day, modifiers, className, ...props }: DayButtonProps) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (modifiers.focused) ref.current?.focus();
  }, [modifiers.focused]);
  const single = modifiers.selected && !modifiers.range_start && !modifiers.range_end && !modifiers.range_middle;
  return (
    <button
      ref={ref}
      type="button"
      data-day={day.date.toLocaleDateString()}
      data-selected-single={single}
      data-range-start={modifiers.range_start}
      data-range-end={modifiers.range_end}
      data-range-middle={modifiers.range_middle}
      className={`flex aspect-square size-auto w-full min-w-(--cell-size) items-center justify-center rounded-lg text-sm leading-none hover:bg-cream data-[range-middle=true]:rounded-none data-[range-middle=true]:bg-cream data-[range-start=true]:bg-brand data-[range-start=true]:text-white data-[range-end=true]:bg-brand data-[range-end=true]:text-white data-[selected-single=true]:bg-brand data-[selected-single=true]:text-white disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${className ?? ""}`}
      {...props}
    />
  );
}

export function DateRangePicker({
  id,
  from,
  to,
  onChange,
  placeholder = "Pick a date",
}: {
  id?: string;
  from?: string;
  to?: string;
  onChange: (range: Range) => void;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const isWide = useSyncExternalStore(
    subscribeWide,
    () => window.matchMedia(WIDE_QUERY).matches,
    () => false
  );

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const fromDate = parse(from);
  const toDate = parse(to);
  const label = (d: Date) => format(d, "LLL dd, y");

  let text: string | null = null;
  if (fromDate) text = toDate && from !== to ? `${label(fromDate)} - ${label(toDate)}` : label(fromDate);

  const today = new Date();
  const presets: { name: string; range: Range }[] = [
    { name: "Today", range: { from: fmt(today), to: fmt(today) } },
    { name: "This week", range: { from: fmt(startOfWeek(today, { weekStartsOn: 1 })), to: fmt(today) } },
    { name: "This month", range: { from: fmt(new Date(today.getFullYear(), today.getMonth(), 1)), to: fmt(today) } },
    { name: "All time", range: {} },
  ];
  const isActive = (r: Range) => (r.from ? from === r.from && (to ?? from) === r.to : !from);

  // Two months side by side: the month before the range end (or today) and that month itself.
  const anchor = toDate ?? fromDate ?? today;
  const firstMonth = isWide ? startOfMonth(subMonths(anchor, 1)) : startOfMonth(anchor);

  const d = getDefaultClassNames();
  const btnNav =
    "inline-flex items-center justify-center rounded-lg hover:bg-cream size-(--cell-size) aria-disabled:opacity-50 p-0 select-none";

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        id={id}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center gap-2 rounded-xl border border-sand bg-white px-3 py-2 text-sm text-left focus:outline-none focus:ring-2 focus:ring-brand"
      >
        <CalendarDays size={16} className="text-black/50 shrink-0" aria-hidden="true" />
        <span className={`truncate ${text ? "" : "text-black/40"}`}>{text ?? placeholder}</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Select date range"
          className="absolute right-0 z-40 mt-1 max-w-[calc(100vw-2rem)] overflow-auto rounded-2xl border border-sand bg-white shadow-lg flex flex-col sm:flex-row"
        >
          <div className="flex sm:flex-col gap-1.5 p-2 overflow-x-auto border-b sm:border-b-0 sm:border-r border-sand">
            {presets.map((p) => (
              <button
                key={p.name}
                type="button"
                onClick={() => {
                  onChange(p.range);
                  setOpen(false);
                }}
                className={`rounded-lg px-3 py-1.5 text-sm text-left whitespace-nowrap ${
                  isActive(p.range) ? "bg-brand text-white" : "hover:bg-cream"
                }`}
              >
                {p.name}
              </button>
            ))}
          </div>
          <div>
            <div className="flex items-center justify-between gap-4 border-b border-sand px-3 py-2.5">
              <p className="text-sm font-medium">Select date range</p>
              {from && (
                <button
                  type="button"
                  onClick={() => onChange({})}
                  className="text-xs text-black/50 hover:text-black flex items-center gap-1 rounded-md px-2 py-1 hover:bg-cream"
                >
                  <X size={12} /> Clear
                </button>
              )}
            </div>
            <DayPicker
              mode="range"
              selected={fromDate ? ({ from: fromDate, to: toDate } as DateRange) : undefined}
              onSelect={(range) => {
                if (range?.from) onChange({ from: fmt(range.from), to: fmt(range.to ?? range.from) });
                else onChange({});
              }}
              numberOfMonths={isWide ? 2 : 1}
              defaultMonth={firstMonth}
              endMonth={today}
              showOutsideDays
              disabled={{ after: new Date() }}
              weekStartsOn={1}
              className="p-3 [--cell-size:2.25rem]"
              classNames={{
                root: `${d.root} w-fit`,
                months: `${d.months} flex gap-4 flex-col md:flex-row relative`,
                month: `${d.month} flex flex-col w-full gap-4`,
                nav: `${d.nav} flex items-center gap-1 w-full absolute top-0 inset-x-0 justify-between`,
                button_previous: `${d.button_previous} ${btnNav}`,
                button_next: `${d.button_next} ${btnNav}`,
                month_caption: `${d.month_caption} flex items-center justify-center h-(--cell-size) w-full px-(--cell-size)`,
                caption_label: `${d.caption_label} select-none font-medium text-sm`,
                month_grid: `${d.month_grid} w-full border-collapse`,
                weekdays: `${d.weekdays} flex`,
                weekday: `${d.weekday} text-black/40 rounded-md flex-1 font-normal text-[0.8rem] select-none`,
                week: `${d.week} flex w-full mt-1`,
                day: `${d.day} relative w-full h-full p-0 text-center group/day aspect-square select-none [&:first-child[data-selected=true]_button]:rounded-l-lg [&:last-child[data-selected=true]_button]:rounded-r-lg`,
                range_start: `${d.range_start} rounded-l-lg bg-cream`,
                range_middle: `${d.range_middle} rounded-none`,
                range_end: `${d.range_end} rounded-r-lg bg-cream`,
                today: `${d.today} font-semibold text-brand`,
                outside: `${d.outside} text-black/30`,
                disabled: `${d.disabled} text-black/25 opacity-50`,
                hidden: `${d.hidden} invisible`,
              }}
              components={{
                Chevron: ({ orientation, className }) =>
                  orientation === "left" ? (
                    <ChevronLeft className={`size-4 ${className ?? ""}`} />
                  ) : (
                    <ChevronRight className={`size-4 ${className ?? ""}`} />
                  ),
                DayButton: CalendarDayButton,
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
