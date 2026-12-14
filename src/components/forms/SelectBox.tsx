import React, { forwardRef, useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '../../lib/utils';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '../../app/components/ui/popover';

export interface SelectOption {
  value: string;
  label: string;
  subtitle?: string;
}

export interface SelectBoxProps extends Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'size'> {
  label?: string;
  options: SelectOption[];
  error?: string;
  hint?: string;
  placeholder?: string;
  searchable?: boolean;
  onValueChange?: (value: string) => void;
  triggerClassName?: string;
  containerClassName?: string;
}

export const SelectBox = forwardRef<HTMLSelectElement, SelectBoxProps>(
  (
    {
      className,
      triggerClassName,
      containerClassName,
      label,
      options = [],
      error,
      hint,
      placeholder = 'Select an option...',
      searchable,
      onValueChange,
      onChange,
      onBlur,
      value,
      defaultValue,
      disabled,
      required,
      name,
      id,
      ...restProps
    },
    forwardedRef
  ) => {
    const innerRef = useRef<HTMLSelectElement | null>(null);
    const pendingValRef = useRef<string>(
      value !== undefined
        ? String(value)
        : defaultValue !== undefined
          ? String(defaultValue)
          : ''
    );
    const [internalVal, setInternalVal] = useState<string>(pendingValRef.current);
    const [isOpen, setIsOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [highlightedIndex, setHighlightedIndex] = useState(0);
    const searchInputRef = useRef<HTMLInputElement>(null);
    const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

    const currentVal = value !== undefined ? String(value) : internalVal;

    // Normalize options so blank/undefined labels never render invisible rows
    const safeOptions = useMemo(
      () =>
        (Array.isArray(options) ? options : []).map((opt) => ({
          ...opt,
          value: String(opt?.value ?? ''),
          label: String(opt?.label ?? opt?.value ?? '').trim() || '(Unnamed)',
        })),
      [options]
    );

    const showSearch = searchable !== undefined ? searchable : safeOptions.length > 7;

    const filteredOptions = useMemo(() => {
      if (!showSearch || !searchQuery.trim()) return safeOptions;
      const q = searchQuery.toLowerCase().trim();
      return safeOptions.filter(
        (o) =>
          o.label.toLowerCase().includes(q) ||
          (o.subtitle && o.subtitle.toLowerCase().includes(q))
      );
    }, [safeOptions, searchQuery, showSearch]);

    const selectedOption = useMemo(
      () => safeOptions.find((o) => o.value === currentVal),
      [safeOptions, currentVal]
    );

    // Sync forwarded ref + intercept React Hook Form programmatic `.value = ...` mutations (reset/setValue)
    const setRefs = (node: HTMLSelectElement | null) => {
      innerRef.current = node;
      if (typeof forwardedRef === 'function') {
        forwardedRef(node);
      } else if (forwardedRef && typeof forwardedRef === 'object') {
        (forwardedRef as React.MutableRefObject<HTMLSelectElement | null>).current = node;
      }
    };

    useEffect(() => {
      const el = innerRef.current;
      if (!el || value !== undefined) return;

      const protoDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
      if (!protoDesc?.get || !protoDesc?.set) return;

      // Apply pending value if options loaded after RHF reset()
      if (pendingValRef.current && protoDesc.get.call(el) !== pendingValRef.current) {
        protoDesc.set.call(el, pendingValRef.current);
      }

      const initialDomVal = protoDesc.get.call(el);
      if (initialDomVal !== undefined && initialDomVal !== internalVal) {
        setInternalVal(String(initialDomVal));
      }

      Object.defineProperty(el, 'value', {
        configurable: true,
        get() {
          const domVal = protoDesc.get!.call(el);
          return domVal !== '' ? domVal : pendingValRef.current;
        },
        set(next: string) {
          const strNext = String(next ?? '');
          pendingValRef.current = strNext;
          protoDesc.set!.call(el, strNext);
          setInternalVal(strNext);
        },
      });

      return () => {
        try {
          delete (el as any).value;
        } catch {}
      };
    }, [safeOptions.length, value]);

    useEffect(() => {
      if (isOpen) {
        setSearchQuery('');
        const idx = safeOptions.findIndex((o) => o.value === currentVal);
        setHighlightedIndex(idx >= 0 ? idx : 0);
        if (showSearch) {
          const t = setTimeout(() => searchInputRef.current?.focus(), 60);
          return () => clearTimeout(t);
        }
      }
    }, [isOpen, showSearch]);

    useEffect(() => {
      if (isOpen && itemRefs.current[highlightedIndex]) {
        itemRefs.current[highlightedIndex]?.scrollIntoView({ block: 'nearest' });
      }
    }, [highlightedIndex, isOpen]);

    const commitValue = (nextVal: string) => {
      const el = innerRef.current;
      pendingValRef.current = nextVal;
      if (value === undefined) {
        setInternalVal(nextVal);
      }

      if (el) {
        const protoDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
        if (protoDesc?.set) {
          protoDesc.set.call(el, nextVal);
        } else {
          el.value = nextVal;
        }

        const syntheticChange = {
          target: el,
          currentTarget: el,
          type: 'change',
        } as unknown as React.ChangeEvent<HTMLSelectElement>;

        onChange?.(syntheticChange);

        const syntheticBlur = {
          target: el,
          currentTarget: el,
          type: 'blur',
        } as unknown as React.FocusEvent<HTMLSelectElement>;
        onBlur?.(syntheticBlur);
      }

      onValueChange?.(nextVal);
      setIsOpen(false);
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
      if (disabled) return;
      if (!isOpen) {
        if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          setIsOpen(true);
        }
        return;
      }

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setHighlightedIndex((prev) => (prev + 1 < filteredOptions.length ? prev + 1 : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setHighlightedIndex((prev) => (prev - 1 >= 0 ? prev - 1 : Math.max(0, filteredOptions.length - 1)));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (filteredOptions[highlightedIndex]) {
          commitValue(filteredOptions[highlightedIndex].value);
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        setIsOpen(false);
      }
    };

    return (
      <div className={cn('w-full space-y-1.5', containerClassName)}>
        {label && (
          <label
            htmlFor={id}
            className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 text-foreground block"
          >
            {label}
            {required && <span className="text-destructive ml-1">*</span>}
          </label>
        )}

        {/* Visually hidden native select keeps React Hook Form ref/register/form compatibility intact */}
        <select
          ref={setRefs}
          id={id}
          name={name}
          disabled={disabled}
          required={required}
          value={value}
          defaultValue={defaultValue}
          onChange={onChange}
          onBlur={onBlur}
          tabIndex={-1}
          aria-hidden="true"
          className="sr-only pointer-events-none"
          {...restProps}
        >
          <option value="">{placeholder}</option>
          {safeOptions.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>

        <Popover open={isOpen} onOpenChange={(next) => !disabled && setIsOpen(next)}>
          <PopoverTrigger asChild>
            <button
              type="button"
              disabled={disabled}
              onKeyDown={handleKeyDown}
              aria-haspopup="listbox"
              aria-expanded={isOpen}
              className={cn(
                'flex h-10 w-full items-center justify-between gap-2 rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground ring-offset-background transition-all shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 text-left',
                disabled ? 'cursor-not-allowed opacity-50 bg-muted/40' : 'cursor-pointer hover:border-primary/50',
                isOpen && 'ring-2 ring-primary/40 border-primary',
                error && 'border-destructive focus-visible:ring-destructive/50',
                className,
                triggerClassName
              )}
            >
              <span className={cn('truncate', !selectedOption && 'text-muted-foreground')}>
                {selectedOption ? selectedOption.label : placeholder}
              </span>
              <ChevronDown
                className={cn(
                  'w-4 h-4 text-muted-foreground shrink-0 transition-transform duration-200',
                  isOpen && 'rotate-180 text-primary'
                )}
              />
            </button>
          </PopoverTrigger>

          <PopoverContent
            align="start"
            sideOffset={6}
            collisionPadding={12}
            className="z-[150] w-[var(--radix-popover-trigger-width)] min-w-[200px] max-w-[92vw] p-0 bg-card text-card-foreground border border-border shadow-2xl rounded-xl overflow-hidden"
          >
            {showSearch && (
              <div className="p-2 border-b border-border bg-muted/30 flex items-center gap-2">
                <Search className="w-3.5 h-3.5 text-muted-foreground shrink-0 ml-1" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setHighlightedIndex(0);
                  }}
                  onKeyDown={handleKeyDown}
                  placeholder="Filter options..."
                  className="flex-1 min-w-0 bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="p-0.5 rounded text-muted-foreground hover:text-foreground"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}

            <div
              role="listbox"
              className="max-h-60 overflow-y-auto p-1 custom-scrollbar divide-y divide-border/30"
            >
              {filteredOptions.length === 0 ? (
                <div className="py-6 px-3 text-center text-xs text-muted-foreground">
                  {safeOptions.length === 0 ? 'No options available' : 'No matching options'}
                </div>
              ) : (
                filteredOptions.map((opt, idx) => {
                  const isSelected = opt.value === currentVal;
                  const isHighlighted = idx === highlightedIndex;
                  return (
                    <button
                      key={`${opt.value}-${idx}`}
                      ref={(el) => {
                        itemRefs.current[idx] = el;
                      }}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => commitValue(opt.value)}
                      onMouseEnter={() => setHighlightedIndex(idx)}
                      className={cn(
                        'w-full flex items-center justify-between gap-2 px-3 py-2.5 sm:py-2 rounded-lg text-sm text-left transition-colors cursor-pointer',
                        isSelected && 'bg-primary/12 text-primary font-semibold',
                        !isSelected && isHighlighted && 'bg-muted/70 text-foreground',
                        !isSelected && !isHighlighted && 'text-foreground hover:bg-muted/50'
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <span className="block truncate">{opt.label}</span>
                        {opt.subtitle && (
                          <span className="block text-[11px] text-muted-foreground truncate">
                            {opt.subtitle}
                          </span>
                        )}
                      </div>
                      {isSelected && <Check className="w-4 h-4 text-primary shrink-0" />}
                    </button>
                  );
                })
              )}
            </div>
          </PopoverContent>
        </Popover>

        {(error || hint) && (
          <p className={cn('text-xs font-medium', error ? 'text-destructive' : 'text-muted-foreground')}>
            {error || hint}
          </p>
        )}
      </div>
    );
  }
);

SelectBox.displayName = 'SelectBox';
