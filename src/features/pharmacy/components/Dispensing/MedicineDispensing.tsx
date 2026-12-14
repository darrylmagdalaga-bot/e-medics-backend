import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Pill,
  Search,
  User,
  Plus,
  Minus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Printer,
  FileText,
  ShieldCheck,
  Calendar,
  AlertTriangle,
  X,
  ChevronDown,
  Package,
  Layers,
  ArrowRight,
  UserCheck,
  Check,
  MapPin,
  Phone,
  ChevronRight
} from 'lucide-react';
import { pharmacyApi } from '../../api';
import { Popover, PopoverTrigger, PopoverContent } from '../../../../app/components/ui/popover';
import { cn } from '../../../../lib/utils';
import { Patient, PharmacyStockItem } from '../../types';

interface BatchAllocation {
  stockId: number;
  lotNumber: string;
  expiryDate: string;
  availableInBatch: number;
  allocatedQuantity: number;
  daysToExpiry?: number;
}

interface CartItem {
  medicineId: number;
  productName: string;
  genericName: string;
  quantity: number;
  availableStock: number;
  dosageInstructions: string;
  allocations?: BatchAllocation[];
  shortageQuantity?: number;
  canFulfill?: boolean;
}

interface MedicineDispensingProps {
  userId?: number;
}

interface DispenseMedicineDropdownProps {
  medicines: (PharmacyStockItem & { totalQty?: number })[];
  value: string;
  onChange: (medicineId: string) => void;
  placeholder?: string;
}

function DispenseMedicineDropdown({
  medicines,
  value,
  onChange,
  placeholder = 'Choose available medicine'
}: DispenseMedicineDropdownProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const selectedMed = useMemo(
    () => medicines.find((m) => String(m.MedicineID) === String(value)),
    [medicines, value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return medicines;
    return medicines.filter((m) =>
      String(m.ProductName || '').toLowerCase().includes(q) ||
      String(m.GenericName || '').toLowerCase().includes(q) ||
      String((m as any).CategoryName || '').toLowerCase().includes(q)
    );
  }, [medicines, query]);

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) setQuery('');
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            'mt-1 w-full min-h-[48px] px-3.5 py-2.5 rounded-xl border text-left flex items-center justify-between gap-2.5 transition-all cursor-pointer',
            'bg-secondary/60 dark:bg-[#101F21] text-foreground',
            open
              ? 'border-[#009B63] dark:border-[#00E69A] ring-2 ring-[#009B63]/25 dark:ring-[#00E69A]/25 shadow-[0_0_16px_rgba(0,230,154,0.14)]'
              : 'border-border hover:border-[#009B63]/60 dark:hover:border-[#00C982]/60'
          )}
          aria-expanded={open}
        >
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div
              className={cn(
                'w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors',
                selectedMed
                  ? 'bg-[#DDF5E9] dark:bg-[#0F3D33] text-[#009B63] dark:text-[#00E69A]'
                  : 'bg-muted dark:bg-[#193336] text-muted-foreground'
              )}
            >
              <Pill className="w-3.5 h-3.5" />
            </div>

            {selectedMed ? (
              <div className="min-w-0 flex-1">
                <div className="text-xs sm:text-sm font-bold text-foreground truncate">
                  {selectedMed.ProductName}
                </div>
                {selectedMed.GenericName && (
                  <div className="text-[11px] text-muted-foreground truncate">
                    {selectedMed.GenericName}
                  </div>
                )}
              </div>
            ) : (
              <span className="text-xs sm:text-sm text-muted-foreground font-medium truncate">
                {placeholder}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {selectedMed && (
              <span
                className={cn(
                  'px-2 py-0.5 rounded-full text-[10px] font-black border',
                  Number((selectedMed as any).totalQty || 0) <= 25
                    ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30'
                    : 'bg-[#DDF5E9] dark:bg-[#0F3D33] text-[#009B63] dark:text-[#00E69A] border-[#009B63]/30 dark:border-[#00C982]/35'
                )}
              >
                {Number((selectedMed as any).totalQty || 0).toLocaleString()} avail
              </span>
            )}
            <ChevronDown
              className={cn(
                'w-4 h-4 text-muted-foreground transition-transform duration-200',
                open && 'rotate-180 text-[#009B63] dark:text-[#00E69A]'
              )}
            />
          </div>
        </button>
      </PopoverTrigger>

      <PopoverContent
        align="start"
        sideOffset={6}
        className="w-[var(--radix-popover-trigger-width)] p-0 rounded-2xl border border-border dark:border-[#254347] bg-popover dark:bg-[#142729] text-foreground shadow-2xl overflow-hidden z-[90]"
      >
        {/* Search Bar inside Dropdown */}
        <div className="p-2.5 border-b border-border dark:border-[#254347] bg-secondary/50 dark:bg-[#101F21]">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search available medicines..."
              className="w-full h-9 pl-8.5 pr-8 rounded-xl border border-border dark:border-[#254347] bg-card dark:bg-[#142729] text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-[#009B63] dark:focus:border-[#00C982]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                aria-label="Clear medicine filter"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Medicine Options */}
        <div className="max-h-64 overflow-y-auto custom-scrollbar p-1.5 space-y-1">
          {filtered.length === 0 ? (
            <div className="py-6 px-3 text-center text-xs text-muted-foreground">
              {medicines.length === 0
                ? 'No non-expired pharmacy stock available.'
                : 'No matching medicine found.'}
            </div>
          ) : (
            filtered.map((m) => {
              const idStr = String(m.MedicineID);
              const isSelected = String(value) === idStr;
              const qty = Number((m as any).totalQty || 0);
              const isLow = qty <= 25;

              return (
                <button
                  key={m.MedicineID}
                  type="button"
                  onClick={() => {
                    onChange(idStr);
                    handleOpenChange(false);
                  }}
                  className={cn(
                    'w-full px-3 py-2.5 rounded-xl flex items-center justify-between gap-2.5 text-left transition-all cursor-pointer min-h-[46px] border',
                    isSelected
                      ? 'bg-[#DDF5E9] dark:bg-[#0F3D33] border-[#009B63]/40 dark:border-[#00C982]/50 text-foreground'
                      : 'border-transparent hover:bg-secondary dark:hover:bg-[#193336] text-foreground'
                  )}
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <div
                      className={cn(
                        'w-7 h-7 rounded-lg flex items-center justify-center shrink-0',
                        isSelected
                          ? 'bg-[#009B63] dark:bg-[#00C982] text-white'
                          : 'bg-secondary dark:bg-[#101F21] text-muted-foreground'
                      )}
                    >
                      {isSelected ? <Check className="w-3.5 h-3.5" /> : <Pill className="w-3.5 h-3.5" />}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-bold text-foreground truncate">
                        {m.ProductName}
                      </div>
                      {m.GenericName && (
                        <div className="text-[11px] text-muted-foreground truncate">
                          {m.GenericName}
                        </div>
                      )}
                    </div>
                  </div>

                  <span
                    className={cn(
                      'px-2.5 py-0.5 rounded-full text-[10px] font-black border shrink-0',
                      isLow
                        ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30'
                        : 'bg-[#DDF5E9] dark:bg-[#0F3D33] text-[#009B63] dark:text-[#00E69A] border-[#009B63]/30 dark:border-[#00C982]/35'
                    )}
                  >
                    {qty.toLocaleString()} avail
                  </span>
                </button>
              );
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}


function getPatientInitials(name?: string): string {
  const clean = String(name || '').trim();
  if (!clean) return 'PT';
  const parts = clean.replace(/,/g, ' ').split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function HighlightMatch({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  if (!q) return <>{text}</>;
  const idx = text.toLowerCase().indexOf(q.toLowerCase());
  if (idx === -1) return <>{text}</>;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="bg-[#009B63]/20 dark:bg-[#00E69A]/25 text-[#007A4D] dark:text-[#00E69A] rounded px-0.5 font-extrabold">
        {text.slice(idx, idx + q.length)}
      </mark>
      {text.slice(idx + q.length)}
    </>
  );
}

interface PharmacyPatientSearchProps {
  selectedPatient: Patient | null;
  onSelect: (patient: Patient) => void;
  onClear: () => void;
}

function PharmacyPatientSearch({ selectedPatient, onSelect, onClear }: PharmacyPatientSearchProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [highlightedIdx, setHighlightedIdx] = useState(0);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );
  const [visualBox, setVisualBox] = useState<{ top: number; height: number } | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const desktopInputRef = useRef<HTMLInputElement>(null);
  const mobileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => setIsMobile(window.innerWidth < 640);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Keyboard-aware visualViewport tracking on mobile
  useEffect(() => {
    if (!isOpen || !isMobile || typeof window === 'undefined') {
      setVisualBox(null);
      return;
    }
    const updateViewport = () => {
      const vv = window.visualViewport;
      if (vv) {
        setVisualBox({ top: Math.max(0, vv.offsetTop), height: Math.max(260, vv.height) });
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
    const focusTimer = setTimeout(() => mobileInputRef.current?.focus(), 80);
    return () => {
      clearTimeout(focusTimer);
      if (vv) {
        vv.removeEventListener('resize', updateViewport);
        vv.removeEventListener('scroll', updateViewport);
      }
      window.removeEventListener('resize', updateViewport);
    };
  }, [isOpen, isMobile]);

  // Close desktop dropdown on outside click
  useEffect(() => {
    if (!isOpen || isMobile) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isOpen, isMobile]);

  // Fetch patients when opened or query changes (debounced)
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    const delay = query.trim() ? 220 : 0;
    const timer = setTimeout(async () => {
      try {
        setLoading(true);
        const data = await pharmacyApi.searchPatients(query.trim());
        if (!cancelled) {
          setResults(Array.isArray(data) ? data : []);
          setHighlightedIdx(0);
          setHasSearched(true);
        }
      } catch (err) {
        console.error('Failed to search patients:', err);
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, delay);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, isOpen]);

  const handleChoose = (p: Patient) => {
    onSelect(p);
    setIsOpen(false);
    setQuery('');
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isOpen) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIdx((prev) => (results.length ? (prev + 1) % results.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIdx((prev) => (results.length ? (prev - 1 + results.length) % results.length : 0));
    } else if (e.key === 'Enter' && results[highlightedIdx]) {
      e.preventDefault();
      handleChoose(results[highlightedIdx]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setIsOpen(false);
    }
  };

  // Selected Patient Card
  if (selectedPatient) {
    return (
      <div className="rounded-2xl border border-[#009B63]/35 dark:border-[#00C982]/40 bg-[#DDF5E9]/45 dark:bg-[#0F3D33]/45 p-3.5 sm:p-4 space-y-3 transition-all">
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-[#009B63] dark:bg-[#00C982] text-white font-black text-sm flex items-center justify-center shrink-0 shadow-sm">
              {getPatientInitials(selectedPatient.FullName)}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="font-bold text-sm sm:text-base text-foreground truncate">
                  {selectedPatient.FullName}
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#009B63]/15 dark:bg-[#00E69A]/15 text-[#007A4D] dark:text-[#00E69A] border border-[#009B63]/25 dark:border-[#00E69A]/30">
                  <UserCheck className="w-3 h-3" /> Verified
                </span>
              </div>
              <div className="text-xs text-muted-foreground font-mono mt-0.5">
                Patient ID: <strong className="text-foreground">#{selectedPatient.PatientID}</strong>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              onClear();
              setIsOpen(true);
            }}
            className="px-3 py-1.5 rounded-xl text-xs font-bold text-[#009B63] dark:text-[#00E69A] bg-card dark:bg-[#142729] border border-[#009B63]/30 dark:border-[#00C982]/35 hover:bg-[#009B63]/10 dark:hover:bg-[#00E69A]/15 active:scale-95 transition-all cursor-pointer shrink-0"
          >
            Change
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#009B63]/15 dark:border-[#00C982]/20 text-xs">
          <div className="flex items-center gap-1.5 text-muted-foreground min-w-0">
            <MapPin className="w-3.5 h-3.5 text-[#009B63] dark:text-[#00E69A] shrink-0" />
            <span className="truncate font-medium text-foreground">{selectedPatient.Barangay || 'Not specified'}</span>
          </div>
          <div className="flex items-center gap-1.5 text-muted-foreground min-w-0">
            <Phone className="w-3.5 h-3.5 text-[#009B63] dark:text-[#00E69A] shrink-0" />
            <span className="truncate font-medium text-foreground">{selectedPatient.ContactNumber || 'No contact'}</span>
          </div>
          {selectedPatient.BirthDate && (
            <div className="col-span-2 flex items-center gap-1.5 text-muted-foreground">
              <Calendar className="w-3.5 h-3.5 text-[#009B63] dark:text-[#00E69A] shrink-0" />
              <span>DOB: <strong className="text-foreground">{new Date(selectedPatient.BirthDate).toLocaleDateString()}</strong></span>
            </div>
          )}
        </div>
      </div>
    );
  }

  const renderResultsList = (mobileLayout: boolean) => {
    if (loading) {
      return (
        <div className="p-3 space-y-2">
          {[1, 2, 3].map((i) => (
            <div key={i} className="flex items-center gap-3 p-2.5 rounded-xl bg-muted/40 dark:bg-[#193336]/50 animate-pulse">
              <div className="w-9 h-9 rounded-xl bg-muted dark:bg-[#254347] shrink-0" />
              <div className="flex-1 space-y-1.5">
                <div className="h-3.5 w-2/3 rounded bg-muted dark:bg-[#254347]" />
                <div className="h-2.5 w-1/2 rounded bg-muted/70 dark:bg-[#254347]/70" />
              </div>
            </div>
          ))}
        </div>
      );
    }

    if (results.length === 0 && hasSearched) {
      return (
        <div className="p-7 text-center space-y-2">
          <div className="w-11 h-11 rounded-2xl bg-muted/60 dark:bg-[#193336] text-muted-foreground flex items-center justify-center mx-auto">
            <User className="w-5 h-5" />
          </div>
          <p className="text-sm font-bold text-foreground">No matching patient found</p>
          <p className="text-xs text-muted-foreground max-w-[240px] mx-auto">
            {query.trim()
              ? <>No registered patient matches <strong className="text-foreground">"{query}"</strong>.</>
              : 'No registered patients available yet.'}
          </p>
          {query.trim() && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="mt-1 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-[#009B63]/15 dark:bg-[#00C982]/15 text-[#009B63] dark:text-[#00E69A] hover:bg-[#009B63]/25 transition-colors cursor-pointer"
            >
              Show All Patients
            </button>
          )}
        </div>
      );
    }

    return (
      <div className={cn('divide-y divide-border/50 dark:divide-[#254347]/70', mobileLayout ? 'flex-1 overflow-y-auto overscroll-contain px-2 py-1.5' : 'max-h-72 overflow-y-auto custom-scrollbar p-1.5')}>
        {results.map((p, idx) => {
          const isHighlighted = !mobileLayout && idx === highlightedIdx;
          return (
            <button
              key={p.PatientID}
              type="button"
              onClick={() => handleChoose(p)}
              onMouseEnter={() => !mobileLayout && setHighlightedIdx(idx)}
              className={cn(
                'w-full text-left rounded-xl flex items-center gap-3 transition-all cursor-pointer group',
                mobileLayout ? 'px-3 py-3 min-h-[60px] active:bg-[#009B63]/15 dark:active:bg-[#00C982]/20' : 'px-3 py-2.5',
                isHighlighted
                  ? 'bg-[#DDF5E9]/70 dark:bg-[#0F3D33]/80'
                  : 'hover:bg-secondary/70 dark:hover:bg-[#193336]/80'
              )}
            >
              <div className="w-9 h-9 rounded-xl bg-[#DDF5E9] dark:bg-[#0F3D33] text-[#009B63] dark:text-[#00E69A] font-black text-xs flex items-center justify-center shrink-0 border border-[#009B63]/20 dark:border-[#00C982]/30">
                {getPatientInitials(p.FullName)}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-sm text-foreground truncate">
                    <HighlightMatch text={p.FullName} query={query} />
                  </span>
                  <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md bg-muted dark:bg-[#101F21] text-muted-foreground border border-border dark:border-[#254347] shrink-0">
                    #{p.PatientID}
                  </span>
                </div>
                <div className="flex items-center gap-2.5 mt-0.5 text-[11px] text-muted-foreground truncate">
                  <span className="inline-flex items-center gap-1 truncate">
                    <MapPin className="w-3 h-3 text-[#009B63]/80 dark:text-[#00E69A]/80 shrink-0" />
                    <span className="truncate">{p.Barangay || 'No barangay'}</span>
                  </span>
                  {p.ContactNumber && (
                    <span className="inline-flex items-center gap-1 shrink-0">
                      <Phone className="w-3 h-3 text-muted-foreground shrink-0" />
                      <HighlightMatch text={p.ContactNumber} query={query} />
                    </span>
                  )}
                </div>
              </div>

              <ChevronRight className="w-4 h-4 text-muted-foreground/60 group-hover:text-[#009B63] dark:group-hover:text-[#00E69A] shrink-0 transition-colors" />
            </button>
          );
        })}
      </div>
    );
  };

  const mobileSheet =
    isMobile && isOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="fixed inset-x-0 z-[140] flex flex-col bg-background dark:bg-[#0D1719] text-foreground animate-in fade-in duration-150"
            style={{
              top: visualBox ? `${visualBox.top}px` : '0px',
              height: visualBox ? `${visualBox.height}px` : '100dvh',
            }}
            role="dialog"
            aria-modal="true"
            aria-label="Search Patient"
          >
            {/* Header */}
            <div className="shrink-0 flex items-center justify-between gap-2 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2.5 border-b border-border dark:border-[#254347] bg-card dark:bg-[#101F21]">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-[#009B63]/15 dark:bg-[#00C982]/15 text-[#009B63] dark:text-[#00E69A] flex items-center justify-center shrink-0">
                  <User className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-foreground truncate">Select Registered Patient</h3>
                  <p className="text-[11px] text-muted-foreground">
                    {loading ? 'Searching...' : `${results.length} patient${results.length === 1 ? '' : 's'} ${query.trim() ? 'matched' : 'available'}`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="w-10 h-10 rounded-xl bg-muted/70 dark:bg-[#193336] text-foreground flex items-center justify-center active:scale-95 transition-all shrink-0"
                aria-label="Close patient search"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* 16px Search Input (no iOS auto-zoom) */}
            <div className="shrink-0 px-3 py-2.5 border-b border-border dark:border-[#254347] bg-secondary/40 dark:bg-[#101F21]/70">
              <div className="flex items-center gap-2 h-11 px-3 rounded-xl bg-background dark:bg-[#142729] border border-[#009B63]/50 dark:border-[#00C982]/50 ring-2 ring-[#009B63]/15 dark:ring-[#00E69A]/15">
                <Search className="w-4 h-4 text-[#009B63] dark:text-[#00E69A] shrink-0" />
                <input
                  ref={mobileInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Type patient name or phone..."
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  className="flex-1 min-w-0 bg-transparent text-base font-medium text-foreground placeholder:text-muted-foreground focus:outline-none"
                />
                {loading ? (
                  <RefreshCw className="w-4 h-4 text-[#009B63] dark:text-[#00E69A] animate-spin shrink-0" />
                ) : query ? (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      mobileInputRef.current?.focus();
                    }}
                    className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground"
                    aria-label="Clear search"
                  >
                    <X className="w-4 h-4" />
                  </button>
                ) : null}
              </div>
            </div>

            {/* Results */}
            {renderResultsList(true)}

            {/* Bottom bar */}
            <div className="shrink-0 px-4 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] border-t border-border dark:border-[#254347] bg-card dark:bg-[#101F21] flex items-center justify-between text-xs text-muted-foreground">
              <span>Tap a patient to select</span>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="px-4 py-2 rounded-xl font-bold bg-secondary dark:bg-[#193336] text-foreground active:scale-95 transition-all"
              >
                Close
              </button>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <div ref={containerRef} className="relative">
      {isMobile ? (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl border border-border dark:border-[#254347] bg-secondary/50 dark:bg-[#101F21] hover:border-[#009B63]/60 dark:hover:border-[#00C982]/60 flex items-center justify-between gap-2.5 text-left transition-all active:scale-[0.99] cursor-pointer"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-[#009B63]/15 dark:bg-[#00C982]/15 text-[#009B63] dark:text-[#00E69A] flex items-center justify-center shrink-0">
              <Search className="w-4 h-4" />
            </div>
            <span className="text-sm text-muted-foreground font-medium truncate">
              Search patient by name or phone...
            </span>
          </div>
          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded-lg bg-[#009B63]/10 dark:bg-[#00C982]/15 text-[#009B63] dark:text-[#00E69A] shrink-0">
            Browse
          </span>
        </button>
      ) : (
        <div
          className={cn(
            'flex items-center gap-2.5 h-11 px-3.5 rounded-xl border bg-secondary/50 dark:bg-[#101F21] transition-all',
            isOpen
              ? 'border-[#009B63] dark:border-[#00E69A] ring-2 ring-[#009B63]/20 dark:ring-[#00E69A]/20 shadow-[0_0_16px_rgba(0,230,154,0.12)]'
              : 'border-border dark:border-[#254347] hover:border-[#009B63]/60 dark:hover:border-[#00C982]/60'
          )}
        >
          <Search className="w-4 h-4 text-[#009B63] dark:text-[#00E69A] shrink-0" />
          <input
            ref={desktopInputRef}
            type="text"
            value={query}
            onFocus={() => setIsOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              if (!isOpen) setIsOpen(true);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Search patient by name, phone, or click to browse..."
            className="flex-1 min-w-0 bg-transparent text-sm font-medium text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          {loading ? (
            <RefreshCw className="w-4 h-4 text-[#009B63] dark:text-[#00E69A] animate-spin shrink-0" />
          ) : query ? (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                desktopInputRef.current?.focus();
              }}
              className="p-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors cursor-pointer"
              title="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : (
            <ChevronDown className={cn('w-4 h-4 text-muted-foreground transition-transform duration-200 shrink-0', isOpen && 'rotate-180 text-[#009B63] dark:text-[#00E69A]')} />
          )}
        </div>
      )}

      {/* Desktop Floating Results Dropdown */}
      {!isMobile && isOpen && (
        <div className="absolute left-0 right-0 mt-2 z-50 rounded-2xl border border-border dark:border-[#254347] bg-popover dark:bg-[#142729] shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
          <div className="px-3.5 py-2 border-b border-border/70 dark:border-[#254347] bg-secondary/40 dark:bg-[#101F21] flex items-center justify-between text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
            <span>{query.trim() ? 'Matching Patients' : 'Registered Patients'}</span>
            <span className="text-[#009B63] dark:text-[#00E69A]">{results.length} shown</span>
          </div>
          {renderResultsList(false)}
        </div>
      )}

      {mobileSheet}
    </div>
  );
}

export function MedicineDispensing({ userId: propUserId }: MedicineDispensingProps = {}) {
  // Resolved authenticated user identity
  const currentUserId = useMemo(() => {
    if (propUserId) return propUserId;
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('pharma_userId') || localStorage.getItem('userId');
      if (stored) return Number(stored);
    }
    return 1;
  }, [propUserId]);

  const currentUserName = useMemo(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('pharma_userName') || localStorage.getItem('userName') || 'City Pharmacist';
    }
    return 'City Pharmacist';
  }, []);

  // Patient state
  const [patientSearch, setPatientSearch] = useState('');
  const [patients, setPatients] = useState<Patient[]>([]);
  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);
  const [searchingPatients, setSearchingPatients] = useState(false);

  // Prescription Metadata state
  const [prescriptionNumber, setPrescriptionNumber] = useState('');
  const [physicianName, setPhysicianName] = useState('');
  const [remarks, setRemarks] = useState('');

  // Medicines inventory state
  const [availableMedicines, setAvailableMedicines] = useState<PharmacyStockItem[]>([]);
  const [loadingMeds, setLoadingMeds] = useState(false);
  const [selectedMedicineId, setSelectedMedicineId] = useState<string>('');
  const [inputQuantity, setInputQuantity] = useState<number>(1);
  const [inputDosage, setInputDosage] = useState<string>('');

  // Cart state
  const [cart, setCart] = useState<CartItem[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [allocatingFefo, setAllocatingFefo] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Pre-dispensing confirmation dialog state
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);

  // Completed Voucher Modal state
  const [completedVoucher, setCompletedVoucher] = useState<{
    dispenseNumber: string;
    saleId: number;
    patientName: string;
    patientBarangay?: string;
    prescriptionNumber?: string;
    physicianName?: string;
    pharmacistName: string;
    dispensedDate: string;
    items: any[];
  } | null>(null);

  // Mobile step state
  const [mobileStep, setMobileStep] = useState<'patient' | 'medicine' | 'review'>('patient');

  // Load available non-expired medicines
  const loadAvailableMedicines = async () => {
    try {
      setLoadingMeds(true);
      const data = await pharmacyApi.getInventory({ status: 'available' });
      // Exclude inactive medicines from new routine dispensing selection (historical inventory still retains them)
      const activeItems = data.filter(
        (item) =>
          item.MedicineIsActive !== false &&
          item.MedicineIsActive !== 0 &&
          String(item.MedicineStatus || 'Active').toLowerCase() === 'active'
      );
      // Deduplicate by MedicineID and sum quantity for selection dropdown
      const grouped: { [id: number]: PharmacyStockItem & { totalQty: number } } = {};
      activeItems.forEach((item) => {
        if (!grouped[item.MedicineID]) {
          grouped[item.MedicineID] = { ...item, totalQty: item.Quantity };
        } else {
          grouped[item.MedicineID].totalQty += item.Quantity;
        }
      });
      setAvailableMedicines(Object.values(grouped));
    } catch (err) {
      console.error('Failed to load medicines:', err);
    } finally {
      setLoadingMeds(false);
    }
  };

  useEffect(() => {
    loadAvailableMedicines();
  }, []);

  // Search patients debounced
  useEffect(() => {
    if (!patientSearch.trim()) {
      setPatients([]);
      return;
    }
    const timeout = setTimeout(async () => {
      try {
        setSearchingPatients(true);
        const results = await pharmacyApi.searchPatients(patientSearch);
        setPatients(results);
      } catch (err) {
        console.error('Failed to search patients:', err);
      } finally {
        setSearchingPatients(false);
      }
    }, 250);
    return () => clearTimeout(timeout);
  }, [patientSearch]);

  // Recalculate FEFO allocations whenever cart items or quantities change
  const recalculateFefoAllocations = async (currentCart: CartItem[]) => {
    if (currentCart.length === 0) return;
    try {
      setAllocatingFefo(true);
      const itemsPayload = currentCart.map((c) => ({
        medicineId: c.medicineId,
        quantity: c.quantity,
      }));
      const preview = await pharmacyApi.previewAllocation(itemsPayload);

      setCart((prev) =>
        prev.map((item) => {
          const match = preview.find((p: any) => p.medicineId === item.medicineId);
          if (match) {
            return {
              ...item,
              allocations: match.allocations || [],
              shortageQuantity: match.shortageQuantity || 0,
              canFulfill: match.canFulfill !== false,
            };
          }
          return item;
        })
      );
    } catch (err) {
      console.error('Failed to preview FEFO allocation:', err);
    } finally {
      setAllocatingFefo(false);
    }
  };

  const handleAddToCart = async () => {
    if (!selectedMedicineId) return;
    const medId = Number(selectedMedicineId);
    const med = availableMedicines.find((m) => m.MedicineID === medId);
    if (!med) return;

    if (inputQuantity <= 0) {
      setFeedback({ type: 'error', message: 'Requested quantity must be greater than zero.' });
      return;
    }

    const available = (med as any).totalQty || 0;
    const existing = cart.find((c) => c.medicineId === medId);
    const totalRequested = (existing ? existing.quantity : 0) + inputQuantity;

    if (totalRequested > available) {
      setFeedback({
        type: 'error',
        message: `Insufficient non-expired stock for ${med.ProductName}. Total available in pharmacy is ${available}, but ${totalRequested} units were requested.`,
      });
      return;
    }

    let updatedCart: CartItem[];
    if (existing) {
      updatedCart = cart.map((c) =>
        c.medicineId === medId
          ? {
              ...c,
              quantity: totalRequested,
              dosageInstructions: inputDosage || c.dosageInstructions,
            }
          : c
      );
    } else {
      updatedCart = [
        ...cart,
        {
          medicineId: medId,
          productName: med.ProductName,
          genericName: med.GenericName || '',
          quantity: inputQuantity,
          availableStock: available,
          dosageInstructions: inputDosage,
        },
      ];
    }

    setCart(updatedCart);
    setSelectedMedicineId('');
    setInputQuantity(1);
    setInputDosage('');
    setFeedback(null);

    // Compute FEFO allocation for updated cart
    await recalculateFefoAllocations(updatedCart);
  };

  const handleRemoveFromCart = (medicineId: number) => {
    const updated = cart.filter((c) => c.medicineId !== medicineId);
    setCart(updated);
    if (updated.length > 0) {
      recalculateFefoAllocations(updated);
    }
  };

  const handleQtyChange = (medicineId: number, delta: number) => {
    const updated = cart.map((c) => {
      if (c.medicineId !== medicineId) return c;
      const newQty = Math.max(1, Math.min(c.availableStock, c.quantity + delta));
      return { ...c, quantity: newQty };
    });
    setCart(updated);
    recalculateFefoAllocations(updated);
  };

  const totalCartUnits = useMemo(() => {
    return cart.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
  }, [cart]);

  const hasShortageInCart = useMemo(() => {
    return cart.some((item) => (item.shortageQuantity || 0) > 0 || item.canFulfill === false);
  }, [cart]);

  // Open confirmation modal
  const handleOpenConfirmModal = () => {
    if (!selectedPatient) {
      setFeedback({ type: 'error', message: 'Please select a registered patient before confirming.' });
      return;
    }
    if (cart.length === 0) {
      setFeedback({ type: 'error', message: 'Please add at least one medicine item to the dispensing cart.' });
      return;
    }
    if (hasShortageInCart) {
      setFeedback({
        type: 'error',
        message: 'Cannot proceed: One or more medicines in your cart exceed available non-expired pharmacy stock.',
      });
      return;
    }
    setFeedback(null);
    setIsConfirmModalOpen(true);
  };

  // Finalize Dispense Execution (Atomic submission)
  const handleFinalizeDispense = async () => {
    if (!selectedPatient || cart.length === 0) return;

    try {
      setSubmitting(true);
      setFeedback(null);

      const payload = {
        patientId: selectedPatient.PatientID,
        prescriptionNumber: prescriptionNumber.trim() || undefined,
        physicianName: physicianName.trim() || undefined,
        remarks: remarks.trim() || undefined,
        userId: currentUserId,
        items: cart.map((c) => ({
          medicineId: c.medicineId,
          quantity: c.quantity,
          dosageInstructions: c.dosageInstructions || undefined,
        })),
      };

      const result = await pharmacyApi.dispense(payload);

      setCompletedVoucher({
        dispenseNumber: result.dispenseNumber,
        saleId: result.saleId,
        patientName: selectedPatient.FullName,
        patientBarangay: selectedPatient.Barangay,
        prescriptionNumber: prescriptionNumber.trim(),
        physicianName: physicianName.trim(),
        pharmacistName: result.dispensedBy?.fullName || currentUserName,
        dispensedDate: new Date().toLocaleString(),
        items: result.dispensedItems || [],
      });

      // Reset form
      setIsConfirmModalOpen(false);
      setCart([]);
      setSelectedPatient(null);
      setPatientSearch('');
      setPrescriptionNumber('');
      setPhysicianName('');
      setRemarks('');
      setMobileStep('patient');
      await loadAvailableMedicines();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to complete medicine dispensing' });
      setIsConfirmModalOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  // ── MOBILE STEP WIZARD BAR ──────────────────────────────────────────────────
  const MobileStepBar = () => (
    <div className="flex items-center gap-0 mb-4">
      {(['patient', 'medicine', 'review'] as const).map((step, idx) => {
        const labels = { patient: '1. Patient', medicine: '2. Medicine', review: '3. Confirm' };
        const isActive = mobileStep === step;
        const isDone =
          (step === 'patient' && (mobileStep === 'medicine' || mobileStep === 'review')) ||
          (step === 'medicine' && mobileStep === 'review');
        return (
          <React.Fragment key={step}>
            <div
              className={`flex-1 py-2 text-center text-xs font-semibold rounded-xl transition-colors ${
                isActive
                  ? 'bg-[#009B63] dark:bg-[#00C982] text-white shadow-xs'
                  : isDone
                  ? 'bg-teal-100 text-teal-700 dark:bg-teal-900/40 dark:text-teal-300'
                  : 'bg-muted text-muted-foreground'
              }`}
            >
              {labels[step]}
            </div>
            {idx < 2 && <div className="w-2 h-0.5 bg-border shrink-0" />}
          </React.Fragment>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-5">
      {/* Feedback Alert Banner */}
      {feedback && (
        <div
          className={`p-4 rounded-2xl flex items-center justify-between border shadow-xs ${
            feedback.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-[#009B63] dark:text-[#00E69A]'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2.5 text-xs sm:text-sm font-semibold">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-[#009B63] dark:text-[#00E69A] shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 text-rose-500 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            onClick={() => setFeedback(null)}
            className="p-1 hover:opacity-75 cursor-pointer font-bold shrink-0 text-muted-foreground"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Authenticated Pharmacist Status Strip */}
      <div className="flex items-center justify-between px-4 py-2.5 bg-card/60 border border-border rounded-xl text-xs">
        <div className="flex items-center gap-2 text-muted-foreground">
          <UserCheck className="w-4 h-4 text-[#009B63] dark:text-[#00E69A]" />
          <span>Dispensing Officer: <strong className="text-foreground">{currentUserName}</strong></span>
          <span className="text-[10px] font-mono text-muted-foreground/70">(ID: #{currentUserId})</span>
        </div>
        <div className="flex items-center gap-1.5 text-[#009B63] dark:text-[#00E69A] font-semibold text-[11px]">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Authenticated Session</span>
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════════════════
          MOBILE WIZARD (< md)
      ═══════════════════════════════════════════════════════════════════ */}
      <div className="md:hidden space-y-4">
        <MobileStepBar />

        {/* ── Step 1: Patient ── */}
        {mobileStep === 'patient' && (
          <div className="bg-card border border-border rounded-2xl p-4 shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
              <User className="w-4 h-4 text-[#009B63] dark:text-[#00E69A]" />
              Patient Identification
            </h3>

            <PharmacyPatientSearch
              selectedPatient={selectedPatient}
              onSelect={(p) => {
                setSelectedPatient(p);
                setFeedback(null);
              }}
              onClear={() => setSelectedPatient(null)}
            />

            {/* Prescription Details */}
            <div className="space-y-3 pt-2 border-t border-border">
              <h4 className="text-xs font-bold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5" /> Prescription Details (Optional)
              </h4>
              <div>
                <label className="text-[11px] font-semibold text-muted-foreground uppercase">Prescription / Rx #</label>
                <input
                  type="text"
                  placeholder="e.g. RX-2026-0042"
                  value={prescriptionNumber}
                  onChange={(e) => setPrescriptionNumber(e.target.value)}
                  className="w-full mt-1 px-3 py-2.5 bg-muted/40 border border-border rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-[#009B63] dark:focus:ring-[#00E69A]/20 text-foreground"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-muted-foreground uppercase">Attending Physician</label>
                <input
                  type="text"
                  placeholder="e.g. Dr. Maria Clara Santos, MD"
                  value={physicianName}
                  onChange={(e) => setPhysicianName(e.target.value)}
                  className="w-full mt-1 px-3 py-2.5 bg-muted/40 border border-border rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-[#009B63] dark:focus:ring-[#00E69A]/20 text-foreground"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-muted-foreground uppercase">Remarks</label>
                <input
                  type="text"
                  placeholder="Special dispensing notes or instructions..."
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  className="w-full mt-1 px-3 py-2.5 bg-muted/40 border border-border rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-[#009B63] dark:focus:ring-[#00E69A]/20 text-foreground"
                />
              </div>
            </div>

            <button
              onClick={() => {
                if (!selectedPatient) {
                  setFeedback({ type: 'error', message: 'Please select a registered patient first.' });
                  return;
                }
                setFeedback(null);
                setMobileStep('medicine');
              }}
              className="w-full py-3.5 bg-[#009B63] hover:bg-[#008653] dark:bg-[#00C982] dark:hover:bg-[#00B070] text-white rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer shadow-xs min-h-[48px]"
            >
              Next: Select Medicine →
            </button>
          </div>
        )}

        {/* ── Step 2: Medicine ── */}
        {mobileStep === 'medicine' && (
          <div className="space-y-4">
            <div className="bg-card border border-border rounded-2xl p-4 shadow-xs space-y-4">
              <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                <Pill className="w-4 h-4 text-[#009B63] dark:text-[#00E69A]" />
                Select Medicine &amp; Quantity
              </h3>

              <div>
                <label className="text-[11px] font-semibold text-muted-foreground uppercase">Medicine</label>
                {loadingMeds ? (
                  <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground py-2">
                    <RefreshCw className="w-4 h-4 animate-spin text-[#009B63] dark:text-[#00E69A]" />
                    Loading available non-expired medicines...
                  </div>
                ) : (
                  <DispenseMedicineDropdown
                    medicines={availableMedicines}
                    value={selectedMedicineId}
                    onChange={setSelectedMedicineId}
                    placeholder="Choose available medicine"
                  />
                )}
              </div>

              <div>
                <label className="text-[11px] font-semibold text-muted-foreground uppercase">Quantity</label>
                <input
                  type="number"
                  min="1"
                  value={inputQuantity}
                  onChange={(e) => setInputQuantity(Math.max(1, parseInt(e.target.value) || 1))}
                  className="w-full mt-1 px-3 py-2.5 bg-muted/40 border border-border rounded-xl text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-[#009B63] dark:focus:ring-[#00E69A]/20"
                />
              </div>

              <button
                onClick={handleAddToCart}
                disabled={!selectedMedicineId}
                className="w-full py-3 bg-[#009B63] hover:bg-[#008653] dark:bg-[#00C982] dark:hover:bg-[#00B070] text-white rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer shadow-xs disabled:opacity-50 min-h-[44px]"
              >
                <Plus className="w-4 h-4" />
                <span>Add to Dispensing Cart</span>
              </button>
            </div>

            {/* Cart Preview in Step 2 */}
            {cart.length > 0 && (
              <div className="bg-card border border-border rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-foreground">Cart Items ({cart.length})</span>
                  <span className="text-[#009B63] dark:text-[#00E69A]">{totalCartUnits} Total Units</span>
                </div>

                <div className="space-y-2">
                  {cart.map((item) => (
                    <div key={item.medicineId} className="p-3 rounded-xl bg-muted/30 border border-border text-xs space-y-1.5">
                      <div className="flex items-center justify-between">
                        <div>
                          <span className="font-bold text-foreground block">{item.productName}</span>
                          <span className="text-[10px] text-muted-foreground">{item.genericName}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-[#009B63] dark:text-[#00E69A] text-sm">{item.quantity} units</span>
                          <button
                            onClick={() => handleRemoveFromCart(item.medicineId)}
                            className="p-1 rounded text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Real Allocated FEFO Batches */}
                      {item.allocations && item.allocations.length > 0 && (
                        <div className="pt-1 border-t border-border/50 text-[11px] space-y-1">
                          <span className="text-[10px] uppercase font-bold text-muted-foreground block">
                            FEFO Allocation:
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {item.allocations.map((alloc, aIdx) => (
                              <span
                                key={aIdx}
                                className="px-2 py-0.5 rounded-lg bg-teal-500/10 border border-teal-500/20 text-[#009B63] dark:text-[#00E69A] font-mono text-[10px]"
                              >
                                Lot {alloc.lotNumber}: <strong>{alloc.allocatedQuantity} units</strong>
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                <div className="flex gap-2.5 pt-2">
                  <button
                    onClick={() => setMobileStep('patient')}
                    className="flex-1 py-3 border border-border text-foreground rounded-xl text-xs font-semibold cursor-pointer min-h-[44px]"
                  >
                    ← Patient
                  </button>
                  <button
                    onClick={() => setMobileStep('review')}
                    className="flex-1 py-3 bg-[#009B63] hover:bg-[#008653] dark:bg-[#00C982] dark:hover:bg-[#00B070] text-white rounded-xl text-xs font-bold cursor-pointer min-h-[44px]"
                  >
                    Review &amp; Confirm →
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── Step 3: Review & Finalize ── */}
        {mobileStep === 'review' && (
          <div className="bg-card border border-border rounded-2xl p-4 shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#009B63] dark:text-[#00E69A]" />
              Finalize Dispensing
            </h3>

            {/* Patient Recap */}
            {selectedPatient && (
              <div className="bg-muted/30 border border-border rounded-xl p-3 text-xs space-y-0.5">
                <div className="font-bold text-foreground">{selectedPatient.FullName}</div>
                <div className="text-muted-foreground">ID: #{selectedPatient.PatientID} · {selectedPatient.Barangay || 'No barangay'}</div>
                {prescriptionNumber && <div className="text-muted-foreground">Rx: {prescriptionNumber}</div>}
              </div>
            )}

            {/* Cart Items Recap */}
            <div className="space-y-2">
              {cart.map((item) => (
                <div key={item.medicineId} className="p-3 rounded-xl bg-muted/20 border border-border text-xs space-y-1.5">
                  <div className="flex items-center justify-between font-bold">
                    <span className="text-foreground">{item.productName}</span>
                    <span className="text-[#009B63] dark:text-[#00E69A] font-mono">{item.quantity} units</span>
                  </div>

                  {item.allocations && item.allocations.length > 0 && (
                    <div className="flex flex-wrap gap-1 text-[10px] font-mono">
                      {item.allocations.map((a, idx) => (
                        <span key={idx} className="px-1.5 py-0.5 rounded bg-teal-500/10 text-[#009B63] dark:text-[#00E69A] dark:text-teal-300 border border-teal-500/20">
                          Lot {a.lotNumber} ({a.allocatedQuantity} units)
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="flex gap-2.5 pt-2">
              <button
                onClick={() => setMobileStep('medicine')}
                className="flex-1 py-3 border border-border text-foreground rounded-xl text-xs font-semibold cursor-pointer min-h-[44px]"
              >
                ← Back
              </button>
              <button
                onClick={handleOpenConfirmModal}
                disabled={submitting || cart.length === 0 || hasShortageInCart}
                className="flex-1 py-3 bg-[#009B63] hover:bg-[#008653] dark:bg-[#00C982] dark:hover:bg-[#00B070] text-white rounded-xl text-xs font-bold cursor-pointer min-h-[44px] disabled:opacity-50"
              >
                Confirm &amp; Dispense
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ═══════════════════════════════════════════════════════════════════
          DESKTOP/TABLET LAYOUT (≥ md)
      ═══════════════════════════════════════════════════════════════════ */}
      <div className="hidden md:grid md:grid-cols-12 gap-6">
        {/* Left Column: Patient & Medicine Selection (5 cols) */}
        <div className="md:col-span-5 space-y-5">
          {/* 1. Patient Selector Card */}
          <div className="bg-card border border-border rounded-2xl p-5 shadow-xs">
            <h3 className="text-sm font-bold text-foreground flex items-center gap-2 mb-3">
              <User className="w-4 h-4 text-[#009B63] dark:text-[#00E69A]" />
              1. Patient Identification
            </h3>

            <PharmacyPatientSearch
              selectedPatient={selectedPatient}
              onSelect={(p) => {
                setSelectedPatient(p);
                setFeedback(null);
              }}
              onClear={() => setSelectedPatient(null)}
            />

            {/* Optional Prescription Metadata */}
            <div className="space-y-3 mt-4 pt-4 border-t border-border">
              <h4 className="text-xs font-bold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5" /> Prescription Details (Optional)
              </h4>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-semibold text-muted-foreground uppercase">Prescription / Rx #</label>
                  <input
                    type="text"
                    placeholder="e.g. RX-2026-0042"
                    value={prescriptionNumber}
                    onChange={(e) => setPrescriptionNumber(e.target.value)}
                    className="w-full mt-1 px-3 py-2 bg-muted/40 border border-border rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-[#009B63] dark:focus:ring-[#00E69A]/20 text-foreground"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-muted-foreground uppercase">Attending Physician</label>
                  <input
                    type="text"
                    placeholder="e.g. Dr. Maria Clara Santos, MD"
                    value={physicianName}
                    onChange={(e) => setPhysicianName(e.target.value)}
                    className="w-full mt-1 px-3 py-2 bg-muted/40 border border-border rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-[#009B63] dark:focus:ring-[#00E69A]/20 text-foreground"
                  />
                </div>
              </div>
              <div>
                <label className="text-[11px] font-semibold text-muted-foreground uppercase">Remarks / Instructions</label>
                <input
                  type="text"
                  placeholder="Special instructions or consultation remarks..."
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  className="w-full mt-1 px-3 py-2 bg-muted/40 border border-border rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-[#009B63] dark:focus:ring-[#00E69A]/20 text-foreground"
                />
              </div>
            </div>
          </div>

          {/* 2. Medicine Selector Card */}
          <div className="bg-card border border-border rounded-2xl p-5 shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
              <Pill className="w-4 h-4 text-[#009B63] dark:text-[#00E69A]" />
              2. Medicine Selection
            </h3>

            <div>
              <label className="text-[11px] font-semibold text-muted-foreground uppercase">Available Medicine *</label>
              {loadingMeds ? (
                <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground py-2">
                  <RefreshCw className="w-4 h-4 animate-spin text-[#009B63] dark:text-[#00E69A]" />
                  Loading non-expired catalog stock...
                </div>
              ) : (
                <DispenseMedicineDropdown
                  medicines={availableMedicines}
                  value={selectedMedicineId}
                  onChange={setSelectedMedicineId}
                  placeholder="Select medicine from pharmacy stock"
                />
              )}
            </div>

            <div>
              <label className="text-[11px] font-semibold text-muted-foreground uppercase">Quantity *</label>
              <input
                type="number"
                min="1"
                value={inputQuantity}
                onChange={(e) => setInputQuantity(Math.max(1, parseInt(e.target.value) || 1))}
                className="w-full mt-1 px-3 py-2 bg-muted/40 border border-border rounded-xl text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-[#009B63] dark:focus:ring-[#00E69A]/20"
              />
            </div>

            <button
              onClick={handleAddToCart}
              disabled={!selectedMedicineId}
              className="w-full py-2.5 bg-[#009B63] hover:bg-[#008653] dark:bg-[#00C982] dark:hover:bg-[#00B070] text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer shadow-xs disabled:opacity-50 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Add to Dispensing Cart</span>
            </button>
          </div>
        </div>

        {/* Right Column: Dispensing Cart & Real-Time FEFO Allocations (7 cols) */}
        <div className="md:col-span-7">
          <div className="bg-card border border-border rounded-2xl p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                  <Package className="w-4 h-4 text-[#009B63] dark:text-[#00E69A]" />
                  <span>3. Dispensing Cart ({cart.length} item{cart.length === 1 ? '' : 's'})</span>
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Automated First-Expiry-First-Out (FEFO) batch allocation preview.
                </p>
              </div>

              <div className="flex items-baseline gap-2">
                <span className="text-xs font-semibold text-muted-foreground">Total Units:</span>
                <span className="text-base font-black text-[#009B63] dark:text-[#00E69A] font-mono">
                  {totalCartUnits}
                </span>
              </div>
            </div>

            {cart.length === 0 ? (
              <div className="py-16 text-center text-muted-foreground text-xs border border-dashed border-border rounded-xl space-y-2">
                <Pill className="w-8 h-8 mx-auto text-muted-foreground/40" />
                <p className="font-semibold text-foreground text-sm">Dispensing Cart is Empty</p>
                <p className="text-xs max-w-sm mx-auto">
                  Select an available medicine and specify the requested quantity to view FEFO batch allocations.
                </p>
              </div>
            ) : (
              <div className="space-y-3.5">
                {cart.map((item) => {
                  const isDeficit = (item.shortageQuantity || 0) > 0 || item.canFulfill === false;

                  return (
                    <div
                      key={item.medicineId}
                      className={`p-4 rounded-xl border bg-card/60 space-y-2.5 transition-colors ${
                        isDeficit
                          ? 'border-destructive/40 bg-destructive/5'
                          : 'border-border hover:border-teal-500/40'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="font-bold text-sm text-foreground">{item.productName}</div>
                          {item.genericName && (
                            <div className="text-[11px] text-muted-foreground">{item.genericName}</div>
                          )}
                        </div>

                        <div className="flex items-center gap-3">
                          <div className="flex items-center gap-1.5 bg-muted/60 px-2 py-1 rounded-lg border border-border">
                            <button
                              onClick={() => handleQtyChange(item.medicineId, -1)}
                              className="p-0.5 rounded text-muted-foreground hover:text-foreground cursor-pointer"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="font-mono font-bold text-xs text-foreground px-1.5">
                              {item.quantity}
                            </span>
                            <button
                              onClick={() => handleQtyChange(item.medicineId, 1)}
                              className="p-0.5 rounded text-muted-foreground hover:text-foreground cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>

                          <button
                            onClick={() => handleRemoveFromCart(item.medicineId)}
                            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                            title="Remove item"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {item.dosageInstructions && (
                        <div className="text-xs text-muted-foreground bg-muted/30 p-2 rounded-lg border border-border/50">
                          <span className="font-semibold text-foreground">Dosage: </span>
                          {item.dosageInstructions}
                        </div>
                      )}

                      {/* FEFO Target Allocation Preview (Non-Duplicated, Accurate Units) */}
                      <div className="pt-2 border-t border-border/60">
                        <div className="flex items-center justify-between text-[11px] font-semibold text-muted-foreground mb-1.5">
                          <span className="flex items-center gap-1">
                            <Layers className="w-3.5 h-3.5 text-[#009B63] dark:text-[#00E69A]" />
                            <span>Proposed FEFO Batch Allocation:</span>
                          </span>
                          <span>Available in Pharmacy: <strong>{item.availableStock}</strong></span>
                        </div>

                        {allocatingFefo ? (
                          <div className="flex items-center gap-1.5 text-xs text-muted-foreground py-1">
                            <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#009B63] dark:text-[#00E69A]" />
                            <span>Recalculating batch allocations...</span>
                          </div>
                        ) : item.allocations && item.allocations.length > 0 ? (
                          <div className="flex flex-wrap gap-2">
                            {item.allocations.map((batch, bIdx) => (
                              <div
                                key={bIdx}
                                className="px-2.5 py-1 rounded-lg bg-teal-500/10 border border-teal-500/20 text-[#009B63] dark:text-[#00E69A] font-mono text-xs flex items-center gap-1.5"
                              >
                                <span className="font-bold">Lot: {batch.lotNumber}</span>
                                <span className="text-muted-foreground text-[10px]">
                                  (Exp: {new Date(batch.expiryDate).toLocaleDateString()})
                                </span>
                                <span className="text-[#009B63] dark:text-[#00E69A] font-bold">
                                  → {batch.allocatedQuantity} units
                                </span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="text-xs text-muted-foreground italic">
                            No batches allocated.
                          </div>
                        )}

                        {isDeficit && (
                          <div className="mt-2 p-2 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs font-semibold flex items-center gap-1.5">
                            <AlertTriangle className="w-4 h-4 shrink-0" />
                            <span>Insufficient stock: Requested quantity exceeds available batches by {item.shortageQuantity} units.</span>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}

                {/* Final Confirmation Strip */}
                <div className="pt-3 border-t border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-xs text-muted-foreground flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#009B63] dark:text-[#00E69A]" />
                    <span>Deduction is atomic, validated server-side, &amp; logged in audit ledger</span>
                  </div>

                  <button
                    onClick={handleOpenConfirmModal}
                    disabled={submitting || !selectedPatient || cart.length === 0 || hasShortageInCart}
                    className="px-6 py-2.5 bg-[#009B63] hover:bg-[#008653] dark:bg-[#00C982] dark:hover:bg-[#00B070] text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <span>Finalize &amp; Dispense ({totalCartUnits} Units)</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════════════════
          CONFIRMATION SUMMARY MODAL (Pre-Dispensing Review)
      ═══════════════════════════════════════════════════════════════════ */}
      {isConfirmModalOpen && selectedPatient && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-card border border-border rounded-3xl shadow-2xl w-full max-w-xl max-h-[92vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-border flex items-center justify-between shrink-0 bg-muted/20">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-teal-500/10 text-[#009B63] dark:text-[#00E69A] flex items-center justify-center font-bold">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-foreground">
                    Confirm Medicine Dispensing
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Verify patient details and FEFO batch deductions before posting.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsConfirmModalOpen(false)}
                className="w-8 h-8 rounded-full bg-muted text-muted-foreground flex items-center justify-center cursor-pointer hover:bg-muted/80"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              {/* Patient & Dispenser Recap */}
              <div className="p-3.5 rounded-xl bg-muted/30 border border-border grid grid-cols-2 gap-2.5">
                <div>
                  <span className="text-[10px] uppercase font-bold text-muted-foreground block">Patient</span>
                  <span className="font-bold text-sm text-foreground block">{selectedPatient.FullName}</span>
                  <span className="text-muted-foreground">ID: #{selectedPatient.PatientID} · {selectedPatient.Barangay || 'No barangay'}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-muted-foreground block">Dispensing Officer</span>
                  <span className="font-bold text-foreground block">{currentUserName}</span>
                  <span className="text-muted-foreground">Session User ID: #{currentUserId}</span>
                </div>
                {prescriptionNumber && (
                  <div>
                    <span className="text-[10px] uppercase font-bold text-muted-foreground block">Prescription / Rx</span>
                    <span className="font-semibold text-foreground">{prescriptionNumber}</span>
                  </div>
                )}
                {physicianName && (
                  <div>
                    <span className="text-[10px] uppercase font-bold text-muted-foreground block">Physician</span>
                    <span className="font-semibold text-foreground">{physicianName}</span>
                  </div>
                )}
              </div>

              {/* Items & FEFO Batches Summary Table */}
              <div className="border border-border rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-muted/50 border-b border-border text-muted-foreground uppercase font-bold tracking-wider">
                    <tr>
                      <th className="py-2.5 px-3">Medicine</th>
                      <th className="py-2.5 px-3 text-right">Requested</th>
                      <th className="py-2.5 px-3">FEFO Batches</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {cart.map((item) => (
                      <tr key={item.medicineId} className="hover:bg-muted/20">
                        <td className="py-2.5 px-3">
                          <span className="font-bold text-foreground block">{item.productName}</span>
                          {item.genericName && (
                            <span className="text-[10px] text-muted-foreground block">{item.genericName}</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-foreground">
                          {item.quantity}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="space-y-1">
                            {item.allocations?.map((alloc, idx) => (
                              <div key={idx} className="font-mono text-[11px] text-[#009B63] dark:text-[#00E69A]">
                                Lot {alloc.lotNumber} → <strong>{alloc.allocatedQuantity} units</strong>
                              </div>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Total Summary */}
              <div className="flex items-center justify-between p-3 rounded-xl bg-teal-500/10 border border-teal-500/20 text-xs">
                <span className="font-bold text-foreground">Total Dispensing Quantity:</span>
                <span className="text-base font-black text-[#009B63] dark:text-[#00E69A] font-mono">
                  {totalCartUnits} units
                </span>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="px-5 py-4 border-t border-border flex items-center justify-end gap-3 shrink-0 bg-muted/10">
              <button
                type="button"
                onClick={() => setIsConfirmModalOpen(false)}
                disabled={submitting}
                className="px-4 py-2.5 border border-border text-foreground hover:bg-muted rounded-xl text-xs font-semibold cursor-pointer min-h-[40px] disabled:opacity-50"
              >
                Back to Edit
              </button>
              <button
                type="button"
                onClick={handleFinalizeDispense}
                disabled={submitting}
                className="px-5 py-2.5 bg-[#009B63] hover:bg-[#008653] dark:bg-[#00C982] dark:hover:bg-[#00B070] text-white rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer shadow-xs min-h-[40px] disabled:opacity-50"
              >
                {submitting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                <span>{submitting ? 'Deducting Stock & Recording...' : 'Confirm & Release Medicines'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════
          COMPLETED DISPENSING VOUCHER MODAL (Printable Record)
      ═══════════════════════════════════════════════════════════════════ */}
      {completedVoucher && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-card border border-border rounded-t-3xl sm:rounded-3xl shadow-2xl w-full sm:max-w-xl flex flex-col overflow-hidden animate-in slide-in-from-bottom sm:zoom-in-95 duration-200">
            {/* Mobile Drag Handle */}
            <div className="flex justify-center pt-3 pb-1 sm:hidden">
              <div className="w-10 h-1 bg-muted-foreground/30 rounded-full" />
            </div>

            <div className="p-5 sm:p-6 space-y-4 overflow-y-auto max-h-[85dvh] voucher-printable">
              <div className="flex items-center justify-between border-b border-border pb-3">
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="w-6 h-6 text-[#009B63] dark:text-[#00E69A] shrink-0" />
                  <div>
                    <div className="text-[10px] font-bold text-[#009B63] dark:text-[#00E69A] uppercase tracking-wider">
                      Catbalogan City Health Office · City Pharmacy
                    </div>
                    <h3 className="text-base font-bold text-foreground">
                      Medicine Dispensing Voucher
                    </h3>
                  </div>
                </div>
                <button
                  onClick={() => setCompletedVoucher(null)}
                  className="text-muted-foreground hover:text-foreground cursor-pointer w-8 h-8 flex items-center justify-center rounded-full hover:bg-muted"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Voucher Metadata */}
              <div className="bg-muted/30 p-4 rounded-2xl border border-border text-xs space-y-1.5 font-mono">
                <div className="text-sm font-bold text-[#009B63] dark:text-[#00E69A]">
                  {completedVoucher.dispenseNumber}
                </div>
                <div className="text-foreground">
                  Patient: <strong>{completedVoucher.patientName}</strong> {completedVoucher.patientBarangay ? `(${completedVoucher.patientBarangay})` : ''}
                </div>
                <div className="text-muted-foreground">Dispensed Date: {completedVoucher.dispensedDate}</div>
                <div className="text-muted-foreground">Dispensed By: <strong>{completedVoucher.pharmacistName}</strong></div>
                {completedVoucher.prescriptionNumber && (
                  <div className="text-muted-foreground">Prescription: {completedVoucher.prescriptionNumber}</div>
                )}
                {completedVoucher.physicianName && (
                  <div className="text-muted-foreground">Doctor: {completedVoucher.physicianName}</div>
                )}
              </div>

              {/* Batch Allocation Lines Table */}
              <div className="border border-border rounded-xl overflow-hidden text-xs">
                <table className="w-full text-left">
                  <thead className="bg-muted/50 font-semibold border-b border-border">
                    <tr>
                      <th className="p-2.5">Medicine</th>
                      <th className="p-2.5">Batch / Lot</th>
                      <th className="p-2.5">Expiry</th>
                      <th className="p-2.5 text-right">Units</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {completedVoucher.items.map((it, idx) => (
                      <tr key={idx} className="hover:bg-muted/20">
                        <td className="p-2.5 font-medium text-foreground">
                          {it.productName || 'Medicine'}
                        </td>
                        <td className="p-2.5 font-mono text-foreground">{it.lotNumber}</td>
                        <td className="p-2.5 text-muted-foreground">{new Date(it.expiryDate).toLocaleDateString()}</td>
                        <td className="p-2.5 text-right font-bold text-[#009B63] dark:text-[#00E69A] font-mono">
                          {it.quantity}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Voucher Action Buttons */}
              <div
                className="flex items-center justify-end gap-3 pt-2"
                style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 0.5rem)' }}
              >
                <button
                  onClick={handlePrint}
                  className="px-4 py-2.5 bg-muted hover:bg-muted/80 text-foreground rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer min-h-[44px]"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Voucher</span>
                </button>
                <button
                  onClick={() => setCompletedVoucher(null)}
                  className="px-5 py-2.5 bg-[#009B63] hover:bg-[#008653] dark:bg-[#00C982] dark:hover:bg-[#00B070] text-white rounded-xl text-xs font-semibold cursor-pointer shadow-xs min-h-[44px]"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
