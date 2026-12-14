import React, { useMemo, useState, useRef, useEffect } from 'react';
import { Check, ChevronDown, Search, X, Pill } from 'lucide-react';
import { Popover, PopoverTrigger, PopoverContent } from '../../../app/components/ui/popover';
import { cn } from '../../../lib/utils';

export interface BhwSelectOption {
  value: string;
  label: string;
  subtitle?: string;
  badge?: string;
  badgeTone?: 'purple' | 'emerald' | 'amber' | 'rose';
}

interface BhwSelectDropdownProps {
  value: string;
  onChange: (value: string) => void;
  options: BhwSelectOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  searchable?: boolean;
  emptyText?: string;
  icon?: React.ElementType;
  tone?: 'purple' | 'amber';
  className?: string;
  triggerClassName?: string;
  ariaLabel?: string;
}

export function BhwSelectDropdown({
  value,
  onChange,
  options,
  placeholder = 'Select an option...',
  searchPlaceholder = 'Search...',
  searchable = false,
  emptyText = 'No matching options found.',
  icon: CustomIcon,
  tone = 'purple',
  className,
  triggerClassName,
  ariaLabel,
}: BhwSelectDropdownProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);

  const selected = useMemo(
    () => options.find((o) => String(o.value) === String(value)),
    [options, value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!searchable || !q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        (o.subtitle && o.subtitle.toLowerCase().includes(q)) ||
        (o.badge && o.badge.toLowerCase().includes(q))
    );
  }, [options, query, searchable]);

  useEffect(() => {
    if (open && searchable) {
      const t = setTimeout(() => searchRef.current?.focus(), 50);
      return () => clearTimeout(t);
    }
    if (!open) setQuery('');
  }, [open, searchable]);

  const badgeStyles: Record<NonNullable<BhwSelectOption['badgeTone']>, string> = {
    purple:
      'bg-[#EBD5FF] dark:bg-[#2A1240] text-[#7200B8] dark:text-[#D66BFF] border-[#8A00D4]/25 dark:border-[#A100FF]/40',
    emerald:
      'bg-emerald-500/15 text-emerald-700 dark:text-[#00D6A0] border-emerald-500/30',
    amber:
      'bg-amber-500/15 text-amber-700 dark:text-[#FFB020] border-amber-500/35',
    rose:
      'bg-rose-500/15 text-rose-700 dark:text-[#FF3864] border-rose-500/35',
  };

  const TriggerIcon = CustomIcon || Pill;

  return (
    <div className={cn('w-full', className)}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={ariaLabel}
            aria-expanded={open}
            className={cn(
              'w-full min-h-[44px] sm:min-h-[42px] px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 transition-all cursor-pointer',
              'bg-card dark:bg-[#10071C] text-foreground',
              tone === 'amber'
                ? open
                  ? 'border-[#FFB020] ring-2 ring-[#FFB020]/25'
                  : 'border-amber-500/45 hover:border-amber-500/80'
                : open
                ? 'border-[#8A00D4] dark:border-[#A100FF] ring-2 ring-[#8A00D4]/20 dark:ring-[#A100FF]/30 shadow-[0_0_16px_rgba(161,0,255,0.16)]'
                : 'border-border dark:border-[#38204F] hover:border-[#8A00D4]/50 dark:hover:border-[#A100FF]/60',
              triggerClassName
            )}
          >
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              {CustomIcon && (
                <div
                  className={cn(
                    'w-7 h-7 rounded-lg flex items-center justify-center shrink-0',
                    selected
                      ? tone === 'amber'
                        ? 'bg-amber-500/15 text-amber-600 dark:text-[#FFB020]'
                        : 'bg-[#EBD5FF] dark:bg-[#2A1240] text-[#8A00D4] dark:text-[#D66BFF]'
                      : 'bg-secondary dark:bg-[#20102F] text-muted-foreground'
                  )}
                >
                  <TriggerIcon className="w-3.5 h-3.5" />
                </div>
              )}

              {selected ? (
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-foreground truncate">
                    {selected.label}
                  </div>
                  {selected.subtitle && (
                    <div className="text-[10.5px] text-muted-foreground truncate">
                      {selected.subtitle}
                    </div>
                  )}
                </div>
              ) : (
                <span className="text-xs text-muted-foreground font-medium truncate">
                  {placeholder}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {selected?.badge && (
                <span
                  className={cn(
                    'px-2 py-0.5 rounded-full text-[10px] font-black border shrink-0',
                    badgeStyles[selected.badgeTone || 'purple']
                  )}
                >
                  {selected.badge}
                </span>
              )}
              <ChevronDown
                className={cn(
                  'w-4 h-4 text-muted-foreground transition-transform duration-200',
                  open &&
                    (tone === 'amber'
                      ? 'rotate-180 text-[#FFB020]'
                      : 'rotate-180 text-[#8A00D4] dark:text-[#D66BFF]')
                )}
              />
            </div>
          </button>
        </PopoverTrigger>

        <PopoverContent
          align="start"
          sideOffset={6}
          className="w-[var(--radix-popover-trigger-width)] min-w-[240px] p-0 rounded-2xl border border-border dark:border-[#38204F] bg-card dark:bg-[#160B24] text-foreground shadow-2xl overflow-hidden z-[110]"
        >
          {searchable && (
            <div className="p-2.5 border-b border-border dark:border-[#38204F] bg-secondary/50 dark:bg-[#10071C]">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                <input
                  ref={searchRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={searchPlaceholder}
                  className="w-full h-9 pl-8.5 pr-8 rounded-xl border border-border dark:border-[#38204F] bg-card dark:bg-[#160B24] text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-[#8A00D4] dark:focus:border-[#A100FF]"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                    aria-label="Clear filter"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="max-h-60 overflow-y-auto overscroll-contain custom-scrollbar p-1.5 space-y-1">
            {filtered.length === 0 ? (
              <div className="py-5 px-3 text-center text-xs text-muted-foreground">
                {emptyText}
              </div>
            ) : (
              filtered.map((opt) => {
                const isSelected = String(value) === String(opt.value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      onChange(opt.value);
                      setOpen(false);
                    }}
                    className={cn(
                      'w-full px-3 py-2.5 rounded-xl flex items-center justify-between gap-2 text-left transition-all cursor-pointer min-h-[42px] border',
                      isSelected
                        ? tone === 'amber'
                          ? 'bg-amber-500/15 border-amber-500/40'
                          : 'bg-[#EBD5FF]/70 dark:bg-[#2A1240] border-[#8A00D4]/40 dark:border-[#A100FF]/60'
                        : 'border-transparent hover:bg-secondary/80 dark:hover:bg-[#20102F]'
                    )}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <div
                        className={cn(
                          'w-5 h-5 rounded-md flex items-center justify-center shrink-0 border',
                          isSelected
                            ? tone === 'amber'
                              ? 'bg-[#FFB020] border-[#FFB020] text-black'
                              : 'bg-[#8A00D4] dark:bg-[#A100FF] border-[#8A00D4] dark:border-[#A100FF] text-white'
                            : 'border-border dark:border-[#38204F] bg-transparent text-transparent'
                        )}
                      >
                        <Check className="w-3 h-3" />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-foreground truncate">
                          {opt.label}
                        </div>
                        {opt.subtitle && (
                          <div className="text-[10.5px] text-muted-foreground truncate">
                            {opt.subtitle}
                          </div>
                        )}
                      </div>
                    </div>

                    {opt.badge && (
                      <span
                        className={cn(
                          'px-2 py-0.5 rounded-full text-[10px] font-black border shrink-0',
                          badgeStyles[opt.badgeTone || 'purple']
                        )}
                      >
                        {opt.badge}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
