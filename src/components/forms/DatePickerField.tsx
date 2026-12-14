import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, Sparkles, X } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface DatePickerFieldProps {
  label?: string;
  value?: string; // ISO date 'YYYY-MM-DD'
  onChange: (value: string) => void;
  error?: string;
  hint?: string;
  disabled?: boolean;
  required?: boolean;
  placeholder?: string;
  minYear?: number;
  maxYear?: number;
  mode?: 'delivery' | 'expiry' | 'general';
  className?: string;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const SHORT_MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
];

const DAYS_OF_WEEK = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseIsoDate(str?: string) {
  if (!str) return null;
  const clean = String(str).slice(0, 10);
  const parts = clean.split('-');
  if (parts.length !== 3) return null;
  const y = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10) - 1;
  const d = parseInt(parts[2], 10);
  if (isNaN(y) || isNaN(m) || isNaN(d) || m < 0 || m > 11 || d < 1 || d > 31) return null;
  return { year: y, month: m, day: d };
}

export function DatePickerField({
  label,
  value,
  onChange,
  error,
  hint,
  disabled = false,
  required = false,
  placeholder = "Select date...",
  minYear,
  maxYear,
  mode = 'delivery',
  className
}: DatePickerFieldProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [pickerView, setPickerView] = useState<'days' | 'months' | 'years'>('days');
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );
  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });

  const triggerRef = useRef<HTMLButtonElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);

  const today = useMemo(() => new Date(), []);
  const todayIso = useMemo(() => toIsoDate(today), [today]);
  const parsed = useMemo(() => parseIsoDate(value), [value]);

  const [viewYear, setViewYear] = useState<number>(() => parsed?.year || today.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(() => parsed?.month ?? today.getMonth());

  // Sync view when external value changes
  useEffect(() => {
    if (parsed) {
      setViewYear(parsed.year);
      setViewMonth(parsed.month);
    }
  }, [value]);

  // Track responsive breakpoint
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => setIsMobile(window.innerWidth < 640);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Compute viewport-clamped floating position on desktop so calendar NEVER clips off bottom/right
  const updatePosition = useCallback(() => {
    if (!triggerRef.current || typeof window === 'undefined') return;
    const rect = triggerRef.current.getBoundingClientRect();
    const popupWidth = 340;
    const popupHeight = 400;
    const margin = 12;

    let left = rect.left;
    if (left + popupWidth > window.innerWidth - margin) {
      left = Math.max(margin, rect.right - popupWidth);
    }
    if (left < margin) left = margin;

    let top = rect.bottom + 6;
    if (top + popupHeight > window.innerHeight - margin) {
      // Flip above trigger if more space above, otherwise clamp inside viewport
      const aboveTop = rect.top - popupHeight - 6;
      top = aboveTop >= margin ? aboveTop : Math.max(margin, window.innerHeight - popupHeight - margin);
    }

    setCoords({ top, left });
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    // For expiry mode with no value yet, default to calendar days (with 1-tap Month/Year switcher)
    setPickerView('days');

    if (!isMobile) {
      updatePosition();
      window.addEventListener('resize', updatePosition);
      window.addEventListener('scroll', updatePosition, true);
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };

    const handlePointerDownOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (
        popupRef.current && !popupRef.current.contains(target) &&
        triggerRef.current && !triggerRef.current.contains(target)
      ) {
        setIsOpen(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDownOutside);

    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDownOutside);
    };
  }, [isOpen, isMobile, updatePosition]);

  const currentYear = today.getFullYear();
  const yearStart = minYear ?? (mode === 'expiry' ? currentYear : currentYear - 8);
  const yearEnd = maxYear ?? (mode === 'expiry' ? currentYear + 12 : currentYear + 6);

  const yearsList = useMemo(() => {
    const list: number[] = [];
    for (let y = yearStart; y <= yearEnd; y++) {
      list.push(y);
    }
    if (viewYear < yearStart) list.unshift(viewYear);
    if (viewYear > yearEnd) list.push(viewYear);
    return list;
  }, [yearStart, yearEnd, viewYear]);

  const calendarDays = useMemo(() => {
    const totalDaysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const startDayOfWeek = new Date(viewYear, viewMonth, 1).getDay();

    const prevMonthDaysCount = new Date(viewYear, viewMonth, 0).getDate();
    const prevDays: { day: number; isCurrentMonth: boolean; iso: string }[] = [];
    for (let i = startDayOfWeek - 1; i >= 0; i--) {
      const d = prevMonthDaysCount - i;
      const prevDate = new Date(viewYear, viewMonth - 1, d);
      prevDays.push({ day: d, isCurrentMonth: false, iso: toIsoDate(prevDate) });
    }

    const currentDays: { day: number; isCurrentMonth: boolean; iso: string }[] = [];
    for (let d = 1; d <= totalDaysInMonth; d++) {
      const curDate = new Date(viewYear, viewMonth, d);
      currentDays.push({ day: d, isCurrentMonth: true, iso: toIsoDate(curDate) });
    }

    const nextDays: { day: number; isCurrentMonth: boolean; iso: string }[] = [];
    const totalRendered = prevDays.length + currentDays.length;
    const remaining = totalRendered <= 35 ? 35 - totalRendered : 42 - totalRendered;
    for (let d = 1; d <= remaining; d++) {
      const nextDate = new Date(viewYear, viewMonth + 1, d);
      nextDays.push({ day: d, isCurrentMonth: false, iso: toIsoDate(nextDate) });
    }

    return [...prevDays, ...currentDays, ...nextDays];
  }, [viewYear, viewMonth]);

  const handleSelectDate = (iso: string) => {
    onChange(iso);
    setIsOpen(false);
  };

  const handleSelectEndOfMonth = (yr: number, mo: number) => {
    const lastDay = new Date(yr, mo + 1, 0);
    const iso = toIsoDate(lastDay);
    onChange(iso);
    setViewYear(yr);
    setViewMonth(mo);
    setIsOpen(false);
  };

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear(y => y - 1);
    } else {
      setViewMonth(m => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear(y => y + 1);
    } else {
      setViewMonth(m => m + 1);
    }
  };

  const handleSetToday = () => {
    onChange(todayIso);
    setViewYear(today.getFullYear());
    setViewMonth(today.getMonth());
    setIsOpen(false);
  };

  const handleSetYesterday = () => {
    const y = new Date();
    y.setDate(y.getDate() - 1);
    const iso = toIsoDate(y);
    onChange(iso);
    setViewYear(y.getFullYear());
    setViewMonth(y.getMonth());
    setIsOpen(false);
  };

  const handleAddYears = (yearsToAdd: number) => {
    const base = parsed ? new Date(parsed.year, parsed.month, parsed.day) : new Date();
    base.setFullYear(base.getFullYear() + yearsToAdd);
    const iso = toIsoDate(base);
    onChange(iso);
    setViewYear(base.getFullYear());
    setViewMonth(base.getMonth());
    setIsOpen(false);
  };

  const displayLabel = useMemo(() => {
    if (!parsed) return null;
    const monthStr = SHORT_MONTH_NAMES[parsed.month];
    return `${monthStr} ${parsed.day}, ${parsed.year}`;
  }, [parsed]);

  const isTodaySelected = value === todayIso;

  const calendarBody = (
    <div className="space-y-2.5">
      {/* Header: Prev / Month & Year Switchers / Next */}
      <div className="flex items-center justify-between gap-1.5 pb-2.5 border-b border-border">
        <button
          type="button"
          onClick={handlePrevMonth}
          className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors shrink-0"
          title="Previous Month"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-1.5 flex-1 justify-center">
          <button
            type="button"
            onClick={() => setPickerView(v => (v === 'months' ? 'days' : 'months'))}
            className={cn(
              "h-8 px-2.5 rounded-lg text-xs sm:text-sm font-bold border transition-colors cursor-pointer",
              pickerView === 'months'
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-muted/60 hover:bg-muted text-foreground border-border"
            )}
          >
            {MONTH_NAMES[viewMonth]}
          </button>

          <button
            type="button"
            onClick={() => setPickerView(v => (v === 'years' ? 'days' : 'years'))}
            className={cn(
              "h-8 px-2.5 rounded-lg text-xs sm:text-sm font-bold border transition-colors cursor-pointer",
              pickerView === 'years'
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-muted/60 hover:bg-muted text-foreground border-border"
            )}
          >
            {viewYear}
          </button>
        </div>

        <button
          type="button"
          onClick={handleNextMonth}
          className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors shrink-0"
          title="Next Month"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Quick Shortcuts Bar */}
      <div className="flex items-center gap-1.5 pb-2 overflow-x-auto no-scrollbar border-b border-border/60">
        <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider shrink-0 mr-0.5">
          Quick:
        </span>

        {mode !== 'expiry' && (
          <button
            type="button"
            onClick={handleSetToday}
            className={cn(
              "px-2.5 py-1 rounded-md text-xs font-semibold transition-colors shrink-0 border",
              isTodaySelected
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-muted/40 hover:bg-muted text-foreground border-border"
            )}
          >
            Today
          </button>
        )}

        {mode === 'delivery' && (
          <button
            type="button"
            onClick={handleSetYesterday}
            className="px-2.5 py-1 rounded-md text-xs font-semibold bg-muted/40 hover:bg-muted text-foreground border border-border transition-colors shrink-0"
          >
            Yesterday
          </button>
        )}

        {mode === 'expiry' && (
          <>
            <button
              type="button"
              onClick={() => handleSelectEndOfMonth(viewYear, viewMonth)}
              className="px-2.5 py-1 rounded-md text-xs font-semibold bg-primary/10 hover:bg-primary/20 text-primary border border-primary/25 transition-colors shrink-0"
              title="Set to end of currently viewed month (standard for MMM-YYYY labels)"
            >
              End of {SHORT_MONTH_NAMES[viewMonth]} {viewYear}
            </button>
            <button
              type="button"
              onClick={() => handleAddYears(1)}
              className="px-2.5 py-1 rounded-md text-xs font-semibold bg-muted/40 hover:bg-muted text-foreground border border-border transition-colors shrink-0"
            >
              +1 Yr
            </button>
            <button
              type="button"
              onClick={() => handleAddYears(2)}
              className="px-2.5 py-1 rounded-md text-xs font-semibold bg-muted/40 hover:bg-muted text-foreground border border-border transition-colors shrink-0"
            >
              +2 Yrs
            </button>
            <button
              type="button"
              onClick={() => handleAddYears(3)}
              className="px-2.5 py-1 rounded-md text-xs font-semibold bg-muted/40 hover:bg-muted text-foreground border border-border transition-colors shrink-0"
            >
              +3 Yrs
            </button>
          </>
        )}
      </div>

      {/* Picker View: Months Grid */}
      {pickerView === 'months' && (
        <div className="grid grid-cols-3 gap-2 py-1">
          {SHORT_MONTH_NAMES.map((mName, idx) => (
            <button
              key={mName}
              type="button"
              onClick={() => {
                setViewMonth(idx);
                if (mode === 'expiry') {
                  // Let user either pick exact day or tap End of Month right away
                  setPickerView('days');
                } else {
                  setPickerView('days');
                }
              }}
              className={cn(
                "h-10 rounded-xl text-xs font-bold border transition-all cursor-pointer",
                viewMonth === idx
                  ? "bg-primary text-primary-foreground border-primary shadow-sm"
                  : "bg-muted/40 hover:bg-muted text-foreground border-border/60"
              )}
            >
              {mName}
            </button>
          ))}
        </div>
      )}

      {/* Picker View: Years Grid */}
      {pickerView === 'years' && (
        <div className="grid grid-cols-3 gap-2 py-1 max-h-56 overflow-y-auto custom-scrollbar">
          {yearsList.map((yr) => (
            <button
              key={yr}
              type="button"
              onClick={() => {
                setViewYear(yr);
                setPickerView('months');
              }}
              className={cn(
                "h-10 rounded-xl text-xs font-bold border transition-all cursor-pointer",
                viewYear === yr
                  ? "bg-primary text-primary-foreground border-primary shadow-sm"
                  : "bg-muted/40 hover:bg-muted text-foreground border-border/60"
              )}
            >
              {yr}
            </button>
          ))}
        </div>
      )}

      {/* Picker View: Calendar Days Grid */}
      {pickerView === 'days' && (
        <>
          <div className="grid grid-cols-7 gap-1 text-center">
            {DAYS_OF_WEEK.map((day, i) => (
              <div
                key={day}
                className={cn(
                  "text-[11px] font-bold py-1",
                  i === 0 || i === 6 ? "text-primary/70" : "text-muted-foreground"
                )}
              >
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {calendarDays.map(({ day, isCurrentMonth, iso }) => {
              const isSelected = value === iso;
              const isToday = todayIso === iso;

              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => handleSelectDate(iso)}
                  className={cn(
                    "h-9 sm:h-8 w-full rounded-lg text-xs font-medium flex items-center justify-center transition-all relative cursor-pointer",
                    !isCurrentMonth && "text-muted-foreground/40 hover:text-foreground hover:bg-muted/30",
                    isCurrentMonth && !isSelected && "text-foreground hover:bg-muted",
                    isSelected && "bg-primary text-primary-foreground font-black shadow-sm scale-105",
                    isToday && !isSelected && "border border-primary/50 font-bold text-primary"
                  )}
                >
                  {day}
                  {isToday && !isSelected && (
                    <span className="absolute bottom-1 w-1 h-1 rounded-full bg-primary" />
                  )}
                </button>
              );
            })}
          </div>
        </>
      )}

      {/* Footer with Direct ISO Input & Done */}
      <div className="pt-2.5 border-t border-border flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <div className="flex items-center gap-1.5">
          <span>Date:</span>
          <input
            type="text"
            placeholder="YYYY-MM-DD"
            value={value || ''}
            onChange={(e) => {
              const val = e.target.value.trim();
              onChange(val);
              const p = parseIsoDate(val);
              if (p) {
                setViewYear(p.year);
                setViewMonth(p.month);
              }
            }}
            className="w-28 px-2 py-1 text-xs font-mono bg-muted/50 border border-border rounded-md text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>

        <button
          type="button"
          onClick={() => setIsOpen(false)}
          className="text-xs font-bold text-primary hover:underline px-2 py-1 cursor-pointer"
        >
          Done
        </button>
      </div>
    </div>
  );

  const portalPopup =
    isOpen && typeof document !== 'undefined'
      ? createPortal(
          isMobile ? (
            <div
              className="fixed inset-0 z-[140] flex items-end justify-center bg-black/55 backdrop-blur-xs animate-in fade-in duration-150"
              onClick={() => setIsOpen(false)}
            >
              <div
                ref={popupRef}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-md bg-card text-card-foreground border-t border-border rounded-t-3xl p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl animate-in slide-in-from-bottom duration-200"
              >
                <div className="flex items-center justify-between pb-3 mb-2 border-b border-border/60">
                  <div className="flex items-center gap-2">
                    <CalendarIcon className="w-4 h-4 text-primary" />
                    <span className="text-sm font-bold text-foreground">
                      {label ? label.replace(/\s*\*\s*$/, '') : mode === 'expiry' ? 'Select Expiration Date' : 'Select Date'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    className="p-1.5 rounded-lg bg-muted/70 text-foreground"
                    aria-label="Close calendar"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                {calendarBody}
              </div>
            </div>
          ) : (
            <div
              ref={popupRef}
              style={{ top: `${coords.top}px`, left: `${coords.left}px` }}
              className="fixed z-[140] w-[340px] p-3.5 bg-card text-card-foreground border border-border shadow-2xl rounded-2xl animate-in fade-in zoom-in-95 duration-150"
            >
              {calendarBody}
            </div>
          ),
          document.body
        )
      : null;

  return (
    <div className={cn("w-full space-y-1.5", className)}>
      {(label || (!disabled && mode !== 'expiry')) && (
        <div className="flex items-center justify-between">
          {label ? (
            <label className="text-sm font-medium leading-none text-foreground flex items-center gap-1">
              {label}
              {required && <span className="text-destructive">*</span>}
            </label>
          ) : (
            <span />
          )}

          {!disabled && mode !== 'expiry' && (
            <button
              type="button"
              onClick={handleSetToday}
              className="text-[11px] font-semibold text-primary hover:text-primary/80 transition-colors flex items-center gap-1 hover:underline cursor-pointer"
              title="Set to today's date"
            >
              <Sparkles className="w-3 h-3 text-primary" />
              Set Today
            </button>
          )}
        </div>
      )}

      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setIsOpen(prev => !prev)}
        className={cn(
          "flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-2.5 py-2 text-sm text-foreground transition-all shadow-sm focus:outline-none focus:ring-2 focus:ring-primary/50 text-left",
          disabled ? "cursor-not-allowed opacity-50 bg-muted/40" : "cursor-pointer",
          error && "border-destructive focus:ring-destructive/50",
          isOpen && "ring-2 ring-primary/40 border-primary"
        )}
      >
        <div className="flex items-center gap-1.5 truncate flex-1 min-w-0">
          <CalendarIcon className="w-4 h-4 text-primary shrink-0" />
          {displayLabel ? (
            <div className="flex items-center gap-1.5 truncate">
              <span className="font-semibold text-foreground tracking-tight text-xs sm:text-sm truncate">
                {displayLabel}
              </span>
              {isTodaySelected && mode !== 'expiry' && (
                <span className="text-[10px] font-bold bg-primary/10 text-primary px-1.5 py-0.5 rounded-full border border-primary/20 shrink-0">
                  Today
                </span>
              )}
            </div>
          ) : (
            <span className="text-muted-foreground text-xs sm:text-sm truncate">{placeholder}</span>
          )}
        </div>

        <ChevronRight className={cn("w-4 h-4 text-muted-foreground transition-transform duration-200 shrink-0 ml-1", isOpen && "rotate-90 text-primary")} />
      </button>

      {portalPopup}

      {(error || hint) && (
        <p className={cn("text-xs font-medium", error ? "text-destructive" : "text-muted-foreground")}>
          {error || hint}
        </p>
      )}
    </div>
  );
}
