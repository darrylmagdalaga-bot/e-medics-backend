import React, { useState, useRef, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Search, ChevronDown, Check, X, Pill } from 'lucide-react';
import { Popover, PopoverTrigger, PopoverContent } from '../../app/components/ui/popover';
import { cn } from '../../lib/utils';

export interface SearchableOption {
  value: string;
  label: string;
  subtitle?: string;
  badge?: string;
}

export interface SearchableSelectProps {
  label?: string;
  value?: string;
  onChange: (value: string) => void;
  options: SearchableOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  error?: string;
  hint?: string;
  disabled?: boolean;
  required?: boolean;
  className?: string;
  allowClear?: boolean;
}

export function SearchableSelect({
  label,
  value,
  onChange,
  options = [],
  placeholder = "Select or search...",
  searchPlaceholder = "Type keyword to search...",
  error,
  hint,
  disabled = false,
  required = false,
  className,
  allowClear = true,
}: SearchableSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );
  const [visualBox, setVisualBox] = useState<{ top: number; height: number } | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  // Track breakpoint for mobile full-screen sheet vs desktop popover
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleResize = () => setIsMobile(window.innerWidth < 640);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Keyboard-aware visualViewport tracking on mobile so the picker NEVER clips under the iOS bar or behind the keyboard
  useEffect(() => {
    if (!isOpen || !isMobile || typeof window === 'undefined') {
      setVisualBox(null);
      return;
    }

    const updateViewport = () => {
      const vv = window.visualViewport;
      if (vv) {
        setVisualBox({
          top: Math.max(0, vv.offsetTop),
          height: Math.max(240, vv.height),
        });
      } else {
        setVisualBox({ top: 0, height: window.innerHeight });
      }
    };

    updateViewport();
    const vv = window.visualViewport;
    if (vv) {
      vv.addEventListener('resize', updateViewport);
      vv.addEventListener('scroll', updateViewport);
    }
    window.addEventListener('resize', updateViewport);

    return () => {
      if (vv) {
        vv.removeEventListener('resize', updateViewport);
        vv.removeEventListener('scroll', updateViewport);
      }
      window.removeEventListener('resize', updateViewport);
    };
  }, [isOpen, isMobile]);

  // Find currently selected option
  const selectedOption = useMemo(() => {
    return options.find(o => String(o.value) === String(value));
  }, [options, value]);

  // Filter options based on search query across label, subtitle, and badge
  const filteredOptions = useMemo(() => {
    if (!searchQuery.trim()) return options;
    const q = searchQuery.toLowerCase().trim();
    return options.filter(o =>
      o.label.toLowerCase().includes(q) ||
      (o.subtitle && o.subtitle.toLowerCase().includes(q)) ||
      (o.badge && o.badge.toLowerCase().includes(q))
    );
  }, [options, searchQuery]);

  // Reset search and highlight when opening
  useEffect(() => {
    if (isOpen) {
      setSearchQuery('');
      const currentIdx = options.findIndex(o => String(o.value) === String(value));
      setHighlightedIndex(currentIdx >= 0 ? currentIdx : 0);

      const timer = setTimeout(() => {
        searchInputRef.current?.focus();
      }, 80);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  // Auto-scroll highlighted item into view (desktop keyboard nav)
  useEffect(() => {
    if (isOpen && !isMobile && itemRefs.current[highlightedIndex]) {
      itemRefs.current[highlightedIndex]?.scrollIntoView({
        block: 'nearest',
        inline: 'nearest'
      });
    }
  }, [highlightedIndex, isOpen, isMobile]);

  const handleSelect = (val: string) => {
    onChange(val);
    setIsOpen(false);
    setSearchQuery('');
  };

  const handleClear = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onChange('');
    setSearchQuery('');
  };

  // Keyboard navigation within list
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isOpen) {
      if (e.key === 'ArrowDown' || e.key === 'Enter') {
        e.preventDefault();
        setIsOpen(true);
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex(prev => (prev + 1 < filteredOptions.length ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex(prev => (prev - 1 >= 0 ? prev - 1 : filteredOptions.length - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filteredOptions[highlightedIndex]) {
        handleSelect(filteredOptions[highlightedIndex].value);
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setIsOpen(false);
    }
  };

  const pickerTitle = label ? label.replace(/\s*\*\s*$/, '') : placeholder.replace(/\.\.\.$/, '');

  const triggerButton = (
    <button
      type="button"
      disabled={disabled}
      onClick={isMobile ? () => !disabled && setIsOpen(true) : undefined}
      onKeyDown={handleKeyDown}
      className={cn(
        "flex h-11 sm:h-10 w-full items-center justify-between rounded-lg sm:rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground transition-all shadow-sm focus:outline-none focus:ring-2 focus:ring-primary/50 text-left group",
        disabled ? "cursor-not-allowed opacity-50 bg-muted/40" : "cursor-pointer",
        error && "border-destructive focus:ring-destructive/50",
        isOpen && "ring-2 ring-primary/40 border-primary"
      )}
      title={selectedOption ? selectedOption.label : placeholder}
    >
      <div className="flex items-center gap-2 truncate flex-1 min-w-0 pr-1">
        <Pill className={cn("w-4 h-4 shrink-0 transition-colors", selectedOption ? "text-primary" : "text-muted-foreground/60")} />
        {selectedOption ? (
          <div className="flex items-center gap-1.5 truncate">
            <span className="font-semibold text-foreground tracking-tight truncate text-sm">
              {selectedOption.label}
            </span>
            {selectedOption.badge && (
              <span className="text-[10px] font-bold text-muted-foreground bg-muted/70 px-1.5 py-0.5 rounded border border-border/50 shrink-0">
                {selectedOption.badge}
              </span>
            )}
          </div>
        ) : (
          <span className="text-muted-foreground text-sm truncate">
            {placeholder}
          </span>
        )}
      </div>

      <div className="flex items-center gap-1 shrink-0 ml-1">
        {allowClear && value && !disabled && (
          <span
            role="button"
            tabIndex={0}
            onClick={handleClear}
            className="p-1.5 sm:p-1 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer"
            title="Clear selection"
          >
            <X className="w-3.5 h-3.5" />
          </span>
        )}

        <ChevronDown className={cn(
          "w-4 h-4 text-muted-foreground transition-transform duration-200",
          isOpen && "rotate-180 text-primary"
        )} />
      </div>
    </button>
  );

  const renderOptionsList = (mobileLayout: boolean) => (
    <div
      ref={listRef}
      className={cn(
        "overflow-y-auto custom-scrollbar divide-y divide-border/40",
        mobileLayout
          ? "flex-1 overscroll-contain px-2 py-1.5"
          : "max-h-64 p-1"
      )}
    >
      {filteredOptions.length === 0 ? (
        <div className="p-8 text-center text-muted-foreground flex flex-col items-center justify-center gap-1.5">
          <Pill className="w-7 h-7 text-muted-foreground/40" />
          <p className="text-sm font-semibold text-foreground">No matches found</p>
          <p className="text-xs text-muted-foreground max-w-[240px]">
            No items match <strong className="text-foreground">"{searchQuery}"</strong>
          </p>
        </div>
      ) : (
        filteredOptions.map((opt, idx) => {
          const isSelected = String(opt.value) === String(value);
          const isHighlighted = !mobileLayout && idx === highlightedIndex;

          return (
            <button
              key={opt.value}
              ref={(el) => { itemRefs.current[idx] = el; }}
              type="button"
              onClick={() => handleSelect(opt.value)}
              onMouseEnter={() => !mobileLayout && setHighlightedIndex(idx)}
              className={cn(
                "w-full text-left rounded-xl transition-all flex items-center gap-3 group cursor-pointer",
                mobileLayout ? "px-3 py-3.5 min-h-[54px] active:bg-primary/15" : "p-2.5 rounded-lg items-start gap-2.5",
                isSelected && "bg-primary/10 text-primary font-bold",
                !isSelected && isHighlighted && "bg-muted/60 text-foreground",
                !isSelected && !isHighlighted && "text-foreground hover:bg-muted/40"
              )}
            >
              <div className={cn(
                "rounded-lg flex items-center justify-center shrink-0 transition-colors",
                mobileLayout ? "w-8 h-8" : "w-6 h-6 rounded-md mt-0.5",
                isSelected ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground group-hover:text-foreground"
              )}>
                {isSelected ? <Check className="w-4 h-4" /> : <Pill className="w-4 h-4" />}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <p className={cn(
                    "truncate tracking-tight",
                    mobileLayout ? "text-sm" : "text-xs",
                    isSelected ? "font-bold text-primary" : "font-semibold text-foreground"
                  )}>
                    {opt.label}
                  </p>
                  {opt.badge && (
                    <span className={cn(
                      "font-bold text-muted-foreground bg-muted/80 px-2 py-0.5 rounded-md border border-border/50 shrink-0",
                      mobileLayout ? "text-[11px]" : "text-[9px] px-1.5"
                    )}>
                      {opt.badge}
                    </span>
                  )}
                </div>

                {opt.subtitle && (
                  <p className={cn(
                    "text-muted-foreground truncate font-normal mt-0.5",
                    mobileLayout ? "text-xs" : "text-[11px]"
                  )}>
                    {opt.subtitle}
                  </p>
                )}
              </div>
            </button>
          );
        })
      )}
    </div>
  );

  // Mobile Full-Viewport Keyboard-Aware Picker Sheet
  const mobileSheet =
    isMobile && isOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="fixed inset-x-0 z-[140] flex flex-col bg-background text-foreground animate-in fade-in duration-150"
            style={{
              top: visualBox ? `${visualBox.top}px` : '0px',
              height: visualBox ? `${visualBox.height}px` : '100dvh',
            }}
            role="dialog"
            aria-modal="true"
            aria-label={pickerTitle}
          >
            {/* Sticky Top Bar (safe-area padded, never clipped) */}
            <div className="shrink-0 flex items-center justify-between gap-2 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2.5 border-b border-border bg-card">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-foreground truncate">{pickerTitle}</h3>
                <p className="text-xs text-muted-foreground">
                  {filteredOptions.length} of {options.length} available
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-muted/70 hover:bg-muted text-foreground active:scale-95 transition-all shrink-0"
                aria-label="Close selector"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Sticky Search Bar (16px text-base prevents iOS Safari auto-zoom) */}
            <div className="shrink-0 px-3 py-2.5 border-b border-border bg-muted/30">
              <div className="flex items-center gap-2 h-11 px-3 rounded-xl bg-background border border-input focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/25 transition-all">
                <Search className="w-4.5 h-4.5 text-primary shrink-0" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setHighlightedIndex(0);
                  }}
                  onKeyDown={handleKeyDown}
                  placeholder={searchPlaceholder}
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  className="flex-1 min-w-0 bg-transparent text-base font-medium text-foreground placeholder:text-muted-foreground focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      searchInputRef.current?.focus();
                    }}
                    className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                    aria-label="Clear search"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Scrollable Options List — fills exact space above soft keyboard */}
            {renderOptionsList(true)}

            {/* Compact Bottom Action Bar */}
            <div className="shrink-0 px-4 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] border-t border-border bg-card flex items-center justify-between gap-2">
              {value && allowClear ? (
                <button
                  type="button"
                  onClick={(e) => {
                    handleClear(e);
                    setIsOpen(false);
                  }}
                  className="px-3 py-2 rounded-xl text-xs font-bold text-destructive bg-destructive/10 hover:bg-destructive/15 active:scale-95 transition-all"
                >
                  Clear Selection
                </button>
              ) : (
                <span className="text-xs text-muted-foreground">Tap an item to select</span>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-secondary text-foreground hover:bg-muted active:scale-95 transition-all"
              >
                Done
              </button>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <div className={cn("w-full space-y-1.5", className)}>
      {label && (
        <div className="flex items-center justify-between">
          <label className="text-sm font-medium leading-none text-foreground flex items-center">
            {label}
            {required && <span className="text-destructive ml-1">*</span>}
          </label>
          {allowClear && value && !disabled && (
            <button
              type="button"
              onClick={handleClear}
              className="text-[11px] text-muted-foreground hover:text-destructive transition-colors font-medium hover:underline"
            >
              Clear
            </button>
          )}
        </div>
      )}

      {isMobile ? (
        <>
          {triggerButton}
          {mobileSheet}
        </>
      ) : (
        <Popover open={isOpen} onOpenChange={setIsOpen}>
          <PopoverTrigger asChild>
            {triggerButton}
          </PopoverTrigger>

          {/* Desktop Search & Selection Dropdown Menu */}
          <PopoverContent
            className="z-[100] w-[var(--radix-popover-trigger-width)] min-w-[320px] max-w-[480px] p-0 bg-card text-card-foreground border border-border shadow-2xl rounded-xl overflow-hidden animate-in zoom-in-95 duration-150"
            align="start"
            sideOffset={6}
            collisionPadding={12}
          >
            {/* Search Box Header */}
            <div className="p-2.5 border-b border-border bg-muted/30 flex items-center gap-2">
              <Search className="w-4 h-4 text-primary shrink-0 ml-1" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setHighlightedIndex(0);
                }}
                onKeyDown={handleKeyDown}
                placeholder={searchPlaceholder}
                className="flex-1 bg-transparent text-sm font-medium text-foreground placeholder:text-muted-foreground focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                  title="Clear search text"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {renderOptionsList(false)}

            {/* Dropdown Footer */}
            <div className="p-2 border-t border-border bg-muted/20 flex items-center justify-between text-[11px] text-muted-foreground px-3">
              <span>
                {filteredOptions.length} of {options.length} items
              </span>

              {value && allowClear && (
                <button
                  type="button"
                  onClick={handleClear}
                  className="font-bold text-destructive hover:underline cursor-pointer"
                >
                  Clear Selection
                </button>
              )}
            </div>
          </PopoverContent>
        </Popover>
      )}

      {/* Error or Hint */}
      {(error || hint) && (
        <p className={cn("text-xs font-medium", error ? "text-destructive" : "text-muted-foreground")}>
          {error || hint}
        </p>
      )}
    </div>
  );
}
