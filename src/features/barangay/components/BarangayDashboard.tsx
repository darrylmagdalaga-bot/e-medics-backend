import React, { useMemo } from 'react';
import {
  Boxes,
  Send,
  ArrowDownToLine,
  Users,
  AlertTriangle,
  Clock,
  CheckCircle2,
  ChevronRight,
  MapPin,
  FileText,
  RotateCcw,
  Calendar,
  Pill,
  TrendingUp,
  ArrowRight,
  RefreshCw,
} from 'lucide-react';
import {
  BarangayScope,
  BarangayStockLot,
  IncomingDistribution,
  BarangayStockRequest,
  BarangayDisbursement,
  MovementLedgerEntry,
} from '../types';
import { CountUpNumber, SpotlightCard, TiltedHeroCard } from '../../../components/ui/react-bits';
import { BarangayBannerIllustration } from './BarangayBannerIllustration';

interface BarangayDashboardProps {
  scope: BarangayScope | null;
  inventory: BarangayStockLot[];
  incoming: IncomingDistribution[];
  requests?: BarangayStockRequest[];
  disbursements: BarangayDisbursement[];
  movements?: MovementLedgerEntry[];
  catalogCount?: number;
  onNavigateTab: (tab: string) => void;
  onInspectRequest?: (requestId: number) => void;
  onRefresh: () => void;
  isLoading: boolean;
}

function formatActivityDate(dateStr?: string) {
  if (!dateStr) return 'Recent';
  const dt = new Date(dateStr);
  if (Number.isNaN(dt.getTime())) return dateStr;
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getRequestStatusBadge(status?: string) {
  switch (status) {
    case 'Fulfilled':
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-[#00D6A0]/15 text-[#00D6A0] border border-[#00D6A0]/30">
          Fulfilled
        </span>
      );
    case 'Approved':
    case 'Partially Approved':
    case 'Partially Fulfilled':
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-[#399BFF]/15 text-[#399BFF] border border-[#399BFF]/30">
          {status}
        </span>
      );
    case 'Under Review':
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-[#FFB020]/15 text-[#FFB020] border border-[#FFB020]/30">
          Under Review
        </span>
      );
    case 'Rejected':
    case 'Cancelled':
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-[#FF3864]/15 text-[#FF3864] border border-[#FF3864]/30">
          {status}
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-[#A100FF]/20 text-[#D66BFF] border border-[#D66BFF]/35">
          {status || 'Submitted'}
        </span>
      );
  }
}

export function BarangayDashboard({
  scope,
  inventory,
  incoming,
  requests = [],
  disbursements,
  movements = [],
  catalogCount = 0,
  onNavigateTab,
  onInspectRequest,
  onRefresh,
  isLoading,
}: BarangayDashboardProps) {
  const currentDateFormatted = new Date().toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  // Live station metrics strictly derived from authenticated facility data
  const activeLots = useMemo(
    () => inventory.filter((i) => i.Quantity > 0 && i.ExpiryStatus !== 'Expired'),
    [inventory]
  );
  const totalStock = useMemo(
    () => activeLots.reduce((sum, item) => sum + item.Quantity, 0),
    [activeLots]
  );
  const distinctMeds = useMemo(
    () => new Set(activeLots.map((i) => i.MedicineID)).size,
    [activeLots]
  );

  const expiringLots = useMemo(
    () =>
      inventory.filter(
        (i) => i.Quantity > 0 && (i.ExpiryStatus === 'Critical' || i.ExpiryStatus === 'Warning')
      ),
    [inventory]
  );
  const expiredLots = useMemo(
    () => inventory.filter((i) => i.Quantity > 0 && i.ExpiryStatus === 'Expired'),
    [inventory]
  );

  const lowStockMeds = useMemo(() => {
    const medBalances = new Map<number, { id: number; name: string; qty: number; reorder: number; batches: number }>();
    activeLots.forEach((lot) => {
      const reorder = (lot as any).ReorderLevel || 20;
      const prev = medBalances.get(lot.MedicineID) || {
        id: lot.MedicineID,
        name: lot.ProductName,
        qty: 0,
        reorder,
        batches: 0,
      };
      prev.qty += lot.Quantity;
      prev.batches += 1;
      medBalances.set(lot.MedicineID, prev);
    });
    return Array.from(medBalances.values()).filter((m) => m.qty <= m.reorder);
  }, [activeLots]);

  const openRequestsList = useMemo(() => {
    const openStatuses = new Set([
      'Draft',
      'Submitted',
      'Pending',
      'Under Review',
      'Approved',
      'Partially Fulfilled',
      'Partially Approved',
    ]);
    return requests
      .filter((r) => openStatuses.has(r.Status))
      .sort((a, b) => new Date(b.CreatedDate).getTime() - new Date(a.CreatedDate).getTime());
  }, [requests]);

  const recentActivities = useMemo(() => {
    type ActivityItem = {
      id: string;
      type: 'release' | 'receipt' | 'request' | 'reversal' | 'incoming';
      title: string;
      subtitle: string;
      qtyLabel: string;
      isPositive: boolean;
      date: string;
      timestamp: number;
      targetTab: string;
    };

    const items: ActivityItem[] = [];

    movements.forEach((m) => {
      const ts = new Date(m.CreatedDate).getTime() || 0;
      if (m.TransactionType === 'RECEIPT') {
        items.push({
          id: `mov-${m.TransactionID}`,
          type: 'receipt',
          title: m.ProductName,
          subtitle: `Receipt Confirmed • ${m.ReferenceNumber}`,
          qtyLabel: `+${Math.abs(m.Quantity)}`,
          isPositive: true,
          date: m.CreatedDate,
          timestamp: ts,
          targetTab: 'reports',
        });
      } else if (m.TransactionType === 'DISBURSEMENT') {
        items.push({
          id: `mov-${m.TransactionID}`,
          type: 'release',
          title: m.ProductName,
          subtitle: `Medicine Released • ${m.ReferenceNumber}`,
          qtyLabel: `-${Math.abs(m.Quantity)}`,
          isPositive: false,
          date: m.CreatedDate,
          timestamp: ts,
          targetTab: 'disburse',
        });
      } else if (m.TransactionType === 'REVERSAL') {
        items.push({
          id: `mov-${m.TransactionID}`,
          type: 'reversal',
          title: m.ProductName,
          subtitle: `Release Reversed • ${m.ReferenceNumber}`,
          qtyLabel: `+${Math.abs(m.Quantity)}`,
          isPositive: true,
          date: m.CreatedDate,
          timestamp: ts,
          targetTab: 'reports',
        });
      }
    });

    incoming.forEach((dist) => {
      items.push({
        id: `inc-${dist.DistributionID}`,
        type: 'incoming',
        title: `Delivery ${dist.DistributionNumber}`,
        subtitle: `Awaiting Receipt • ${dist.ItemCount} item(s)`,
        qtyLabel: `${dist.TotalQuantityIssued} units`,
        isPositive: true,
        date: dist.ReleasedDate,
        timestamp: new Date(dist.ReleasedDate).getTime() || 0,
        targetTab: 'receive',
      });
    });

    requests.slice(0, 5).forEach((req) => {
      items.push({
        id: `req-${req.StockRequestID}`,
        type: 'request',
        title: `Request ${req.RequestNumber}`,
        subtitle: `Status: ${req.Status}`,
        qtyLabel: `${req.ItemCount || 0} items`,
        isPositive: true,
        date: req.CreatedDate,
        timestamp: new Date(req.CreatedDate).getTime() || 0,
        targetTab: 'requests',
      });
    });

    return items.sort((a, b) => b.timestamp - a.timestamp).slice(0, 5);
  }, [movements, incoming, requests]);

  if (isLoading && inventory.length === 0 && requests.length === 0) {
    return (
      <div className="space-y-4 sm:space-y-5 animate-pulse" aria-busy="true" aria-label="Loading BHW Dashboard">
        <div className="h-44 rounded-3xl bg-card border border-border" />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-24 rounded-2xl bg-card border border-border" />
          ))}
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-28 rounded-2xl bg-card border border-border" />
          ))}
        </div>
        <div className="h-56 rounded-3xl bg-card border border-border" />
      </div>
    );
  }

  const stationBadge = scope?.barangay
    ? `BHS ${scope.barangay}`
    : scope?.locationName || 'Assigned Station';
  return (
    <div className="space-y-4 sm:space-y-5 font-sans">
      {/* ========================================================= */}
      {/* 1. DASHBOARD HERO SECTION (Section 6 & Reference Image)   */}
      {/* ========================================================= */}
      <TiltedHeroCard
        maxTilt={2.5}
        spotlightColor="rgba(161, 0, 255, 0.18)"
        className="rounded-2xl sm:rounded-3xl border border-[#E7D9F3] dark:border-[#38204F] bg-gradient-to-r from-[#F3E8FF] via-[#EBD5FF] to-[#DEC0FA] dark:from-[#0C0416] dark:via-[#160B24] dark:to-[#1C0A30] shadow-[0_8px_32px_rgba(0,0,0,0.35)] overflow-hidden"
      >
        {/* Subtle Neon-Purple Wave & Ambient Lighting Behind Hero */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden z-0">
          <div
            className="absolute right-[8%] top-[5%] w-56 h-56 sm:w-80 sm:h-80 rounded-full blur-3xl opacity-35 dark:opacity-90"
            style={{
              background:
                'radial-gradient(circle, rgba(161, 0, 255, 0.52) 0%, rgba(234, 85, 255, 0.22) 45%, transparent 72%)',
            }}
          />
          <svg
            viewBox="0 0 800 320"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full opacity-30 dark:opacity-85"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="bhwWaveFill1" x1="0%" y1="0%" x2="20%" y2="100%">
                <stop offset="0%" stopColor="#3B0B63" stopOpacity="0.88" />
                <stop offset="100%" stopColor="#120520" stopOpacity="0.96" />
              </linearGradient>
              <linearGradient id="bhwWaveFill2" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#260842" stopOpacity="0.92" />
                <stop offset="100%" stopColor="#0B0314" stopOpacity="0.98" />
              </linearGradient>
              <linearGradient id="bhwWaveRim" x1="0%" y1="100%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#EA55FF" stopOpacity="0.1" />
                <stop offset="50%" stopColor="#EA55FF" stopOpacity="0.85" />
                <stop offset="100%" stopColor="#A100FF" stopOpacity="0.2" />
              </linearGradient>
            </defs>
            <path d="M 350 320 Q 475 150 635 215 L 635 320 Z" fill="url(#bhwWaveFill1)" />
            <path
              d="M 350 320 Q 475 150 635 215"
              fill="none"
              stroke="url(#bhwWaveRim)"
              strokeWidth="2"
            />
            <path
              d="M 475 320 C 565 235, 655 95, 800 55 L 800 320 Z"
              fill="url(#bhwWaveFill2)"
            />
            <path
              d="M 475 320 C 565 235, 655 95, 800 55"
              fill="none"
              stroke="url(#bhwWaveRim)"
              strokeWidth="1.5"
              opacity="0.55"
            />
          </svg>
        </div>

        <div className="relative z-10 flex flex-row items-stretch justify-between">
          {/* Left Column: Date Pill + Title + Description + Station/Active Pills */}
          <div className="flex-1 min-w-0 p-3.5 sm:p-5 lg:p-6 flex flex-col justify-center">
            <div className="mb-2 sm:mb-2.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] sm:text-xs font-bold bg-white/85 dark:bg-[#20102F]/90 text-foreground border border-[#8A00D4]/25 dark:border-[#38204F] shadow-2xs shrink-0">
                <Calendar className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#8A00D4] dark:text-[#D66BFF] shrink-0" />
                <span>{currentDateFormatted}</span>
              </span>
            </div>

            <h1 className="text-xl sm:text-2xl lg:text-[28px] font-black tracking-tight leading-tight text-foreground">
              BHW Dashboard
            </h1>
            <p className="text-xs sm:text-sm mt-1 leading-snug max-w-md text-muted-foreground">
              Manage medicine inventory, stock requests, receipts, and medicine release.
            </p>

            <div className="flex flex-wrap items-center gap-2 mt-3 sm:mt-3.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] sm:text-xs font-bold bg-white/80 dark:bg-[#20102F]/90 text-foreground border border-[#8A00D4]/25 dark:border-[#38204F]">
                <MapPin className="w-3.5 h-3.5 text-[#8A00D4] dark:text-[#D66BFF] shrink-0" />
                <span className="truncate max-w-[160px] sm:max-w-none">{stationBadge}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] sm:text-xs font-bold bg-white/80 dark:bg-[#20102F]/90 text-foreground border border-[#8A00D4]/25 dark:border-[#38204F]">
                <span className="w-2 h-2 rounded-full bg-[#00D6A0] shadow-[0_0_8px_#00D6A0] shrink-0" />
                <span>Active</span>
              </span>
            </div>
          </div>

          {/* Right Column: 3D Purple Healthcare Station Illustration */}
          <div className="shrink-0 self-end flex items-end justify-end overflow-hidden pr-1 sm:pr-3 pt-2">
            <BarangayBannerIllustration className="w-36 min-[380px]:w-44 sm:w-56 md:w-68 lg:w-76 h-auto max-h-34 min-[380px]:max-h-38 sm:max-h-44 md:max-h-48 object-contain object-bottom transition-transform duration-300 hover:scale-[1.03]" />
          </div>
        </div>
      </TiltedHeroCard>

      {/* ========================================================= */}
      {/* 2. QUICK ACTIONS (Section 7 & Reference Image)            */}
      {/* ========================================================= */}
      <section aria-label="Quick Actions" className="space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-base sm:text-lg font-black text-foreground tracking-tight">
            Quick Actions
          </h2>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onRefresh}
              className="inline-flex items-center gap-1 text-xs font-bold text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
              title="Refresh Station Data"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-[#D66BFF]' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('reports')}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#8A00D4] dark:text-[#D66BFF] hover:underline cursor-pointer"
            >
              <span>View All</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3.5">
          {/* 1. Primary Action: Release Medicine (Glowing Neon-Purple Card) */}
          <button
            type="button"
            onClick={() => onNavigateTab('disburse')}
            className="group relative flex flex-col items-center justify-center text-center p-3.5 sm:p-4 rounded-2xl border border-[#8A00D4] dark:border-[#EA55FF] bg-gradient-to-b from-[#EBD5FF] to-[#DEC0FA] dark:from-[#3D0D6B] dark:via-[#280949] dark:to-[#1A0631] shadow-[0_0_22px_rgba(161,0,255,0.32),inset_0_0_16px_rgba(234,85,255,0.14)] hover:brightness-110 transition-all cursor-pointer min-h-[96px]"
          >
            <div className="w-9 h-9 rounded-full bg-white/70 dark:bg-[#A100FF]/30 border border-[#8A00D4]/30 dark:border-[#EA55FF]/50 flex items-center justify-center text-[#8A00D4] dark:text-white mb-1.5 group-hover:scale-105 transition-transform">
              <Pill className="w-4.5 h-4.5" />
            </div>
            <span className="text-xs sm:text-[13px] font-black text-foreground leading-tight">
              Release
              <br />
              Medicine
            </span>
          </button>

          {/* 2. Confirm Receipt */}
          <button
            type="button"
            onClick={() => onNavigateTab('receive')}
            className="group relative flex flex-col items-center justify-center text-center p-3.5 sm:p-4 rounded-2xl border border-border bg-card hover:bg-popover hover:border-[#A100FF]/60 transition-all cursor-pointer min-h-[96px]"
          >
            {incoming.length > 0 && (
              <span className="absolute top-2.5 right-2.5 min-w-[20px] h-5 px-1.5 rounded-full bg-[#A100FF] text-white text-[10px] font-black flex items-center justify-center shadow-[0_0_10px_rgba(161,0,255,0.5)]">
                {incoming.length}
              </span>
            )}
            <div className="w-9 h-9 rounded-full bg-secondary dark:bg-[#20102F] border border-border flex items-center justify-center text-[#8A00D4] dark:text-[#D66BFF] mb-1.5 group-hover:scale-105 transition-transform">
              <ArrowDownToLine className="w-4.5 h-4.5" />
            </div>
            <span className="text-xs sm:text-[13px] font-black text-foreground leading-tight">
              Confirm
              <br />
              Receipt
            </span>
          </button>

          {/* 3. Request Stock */}
          <button
            type="button"
            onClick={() => onNavigateTab('requests')}
            className="group relative flex flex-col items-center justify-center text-center p-3.5 sm:p-4 rounded-2xl border border-border bg-card hover:bg-popover hover:border-[#A100FF]/60 transition-all cursor-pointer min-h-[96px]"
          >
            {openRequestsList.length > 0 && (
              <span className="absolute top-2.5 right-2.5 min-w-[20px] h-5 px-1.5 rounded-full bg-[#A100FF] text-white text-[10px] font-black flex items-center justify-center shadow-[0_0_10px_rgba(161,0,255,0.5)]">
                {openRequestsList.length}
              </span>
            )}
            <div className="w-9 h-9 rounded-full bg-secondary dark:bg-[#20102F] border border-border flex items-center justify-center text-[#8A00D4] dark:text-[#D66BFF] mb-1.5 group-hover:scale-105 transition-transform">
              <Send className="w-4.5 h-4.5" />
            </div>
            <span className="text-xs sm:text-[13px] font-black text-foreground leading-tight">
              Request
              <br />
              Stock
            </span>
          </button>

          {/* 4. View Inventory */}
          <button
            type="button"
            onClick={() => onNavigateTab('inventory')}
            className="group relative flex flex-col items-center justify-center text-center p-3.5 sm:p-4 rounded-2xl border border-border bg-card hover:bg-popover hover:border-[#A100FF]/60 transition-all cursor-pointer min-h-[96px]"
          >
            <div className="w-9 h-9 rounded-full bg-secondary dark:bg-[#20102F] border border-border flex items-center justify-center text-[#8A00D4] dark:text-[#D66BFF] mb-1.5 group-hover:scale-105 transition-transform">
              <Boxes className="w-4.5 h-4.5" />
            </div>
            <span className="text-xs sm:text-[13px] font-black text-foreground leading-tight">
              View
              <br />
              Inventory
            </span>
          </button>
        </div>
      </section>

      {/* ========================================================= */}
      {/* 3. STATION OVERVIEW (Section 8 & Reference Image)         */}
      {/* ========================================================= */}
      <section aria-label="Station Overview" className="space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-base sm:text-lg font-black text-foreground tracking-tight">
            Station Overview
          </h2>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#81728F] dark:text-[#A18DB8]">
            <TrendingUp className="w-3.5 h-3.5 text-[#8A00D4] dark:text-[#D66BFF]" />
            <span>Live station figures</span>
          </span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
          {/* Metric 1: Total Medicines */}
          <SpotlightCard
            onClick={() => onNavigateTab('inventory')}
            spotlightColor="rgba(161, 0, 255, 0.16)"
            className="p-3.5 sm:p-4 flex items-center justify-between gap-2 hover:border-[#A100FF]/55 min-h-[104px]"
          >
            <div className="flex items-start gap-2.5 sm:gap-3 min-w-0">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-secondary dark:bg-[#2A1240] border border-border text-[#8A00D4] dark:text-[#D66BFF] flex items-center justify-center shrink-0 mt-0.5">
                <Pill className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <span className="text-xs font-bold text-foreground block">
                  Total Medicines
                </span>
                <div className="text-xl sm:text-2xl font-black text-foreground tracking-tight mt-0.5">
                  <CountUpNumber value={distinctMeds} />
                </div>
                <p className="text-[11px] text-[#81728F] dark:text-[#A18DB8] mt-0.5 leading-snug">
                  {(catalogCount || distinctMeds).toLocaleString()} in active catalog
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[#81728F] dark:text-[#A18DB8] shrink-0" />
          </SpotlightCard>

          {/* Metric 2: Available Stock */}
          <SpotlightCard
            onClick={() => onNavigateTab('inventory')}
            spotlightColor="rgba(161, 0, 255, 0.16)"
            className="p-3.5 sm:p-4 flex items-center justify-between gap-2 hover:border-[#A100FF]/55 min-h-[104px]"
          >
            <div className="flex items-start gap-2.5 sm:gap-3 min-w-0">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-secondary dark:bg-[#2A1240] border border-border text-[#8A00D4] dark:text-[#D66BFF] flex items-center justify-center shrink-0 mt-0.5">
                <Boxes className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <span className="text-xs font-bold text-foreground block">
                  Available Stock
                </span>
                <div className="text-xl sm:text-2xl font-black text-foreground tracking-tight mt-0.5">
                  <CountUpNumber value={totalStock} />
                </div>
                <p className="text-[11px] text-[#81728F] dark:text-[#A18DB8] mt-0.5 leading-snug">
                  Across {activeLots.length} non-expired batches
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[#81728F] dark:text-[#A18DB8] shrink-0" />
          </SpotlightCard>

          {/* Metric 3: Low Stock */}
          <SpotlightCard
            onClick={() => onNavigateTab('inventory')}
            spotlightColor="rgba(255, 176, 32, 0.16)"
            className="p-3.5 sm:p-4 flex items-center justify-between gap-2 hover:border-[#FFB020]/55 min-h-[104px]"
          >
            <div className="flex items-start gap-2.5 sm:gap-3 min-w-0">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#FFB020]/15 border border-[#FFB020]/35 text-[#FFB020] flex items-center justify-center shrink-0 mt-0.5">
                <AlertTriangle className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <span className="text-xs font-bold text-foreground block">
                  Low Stock
                </span>
                <div className="text-xl sm:text-2xl font-black text-foreground tracking-tight mt-0.5">
                  <CountUpNumber value={lowStockMeds.length} />
                </div>
                <p className="text-[11px] text-[#81728F] dark:text-[#A18DB8] mt-0.5 leading-snug">
                  At or below reorder level
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[#81728F] dark:text-[#A18DB8] shrink-0" />
          </SpotlightCard>

          {/* Metric 4: Expiring Batches */}
          <SpotlightCard
            onClick={() => onNavigateTab('inventory')}
            spotlightColor="rgba(161, 0, 255, 0.16)"
            className="p-3.5 sm:p-4 flex items-center justify-between gap-2 hover:border-[#A100FF]/55 min-h-[104px]"
          >
            <div className="flex items-start gap-2.5 sm:gap-3 min-w-0">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-secondary dark:bg-[#2A1240] border border-border text-[#8A00D4] dark:text-[#D66BFF] flex items-center justify-center shrink-0 mt-0.5">
                <Clock className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <span className="text-xs font-bold text-foreground block">
                  Expiring Batches
                </span>
                <div className="text-xl sm:text-2xl font-black text-foreground tracking-tight mt-0.5">
                  <CountUpNumber value={expiringLots.length} />
                </div>
                <p className="text-[11px] text-[#81728F] dark:text-[#A18DB8] mt-0.5 leading-snug">
                  Within 90-day FEFO window
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[#81728F] dark:text-[#A18DB8] shrink-0" />
          </SpotlightCard>
        </div>
      </section>
      {/* ========================================================= */}
      {/* 4. INVENTORY ALERTS & FEFO PRIORITY (Section 9 & Ref)     */}
      {/* ========================================================= */}
      <section
        aria-label="Inventory Alerts and FEFO Priority"
        className="rounded-2xl sm:rounded-3xl border border-border bg-card p-4 sm:p-5 shadow-xs space-y-3.5"
      >
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-full bg-[#FFB020]/15 border border-[#FFB020]/35 text-[#FFB020] flex items-center justify-center shrink-0 mt-0.5">
              <AlertTriangle className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-black text-foreground leading-tight">
                Inventory Alerts &amp; FEFO Priority
              </h2>
              <p className="text-xs text-[#81728F] dark:text-[#A18DB8] mt-0.5 leading-snug">
                Expired stock (blocked), near-expiry batches, and low-stock medicines.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigateTab('inventory')}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[#8A00D4]/40 dark:border-[#D66BFF]/50 bg-secondary dark:bg-[#20102F] text-foreground text-xs font-bold hover:border-[#EA55FF] transition-all shrink-0 cursor-pointer"
          >
            <span>View Inventory</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* 3 Distinct Semantic Summary Indicators (EXPIRED | NEAR EXPIRY | LOW STOCK) */}
        <div className="grid grid-cols-3 gap-2.5">
          {/* Expired: Red (#FF3864) */}
          <button
            type="button"
            onClick={() => onNavigateTab('inventory')}
            className="rounded-2xl border border-[#FF3864]/45 bg-[#FF3864]/10 dark:bg-gradient-to-b dark:from-[#290919] dark:to-[#180510] py-2.5 px-2 text-center transition-all hover:brightness-110 cursor-pointer"
          >
            <div className="text-[10px] font-black uppercase tracking-wider text-[#FF3864] dark:text-[#FF8DA6]">
              EXPIRED
            </div>
            <div className="text-lg sm:text-xl font-black text-foreground mt-0.5">
              {expiredLots.length}
            </div>
          </button>

          {/* Near Expiry: Orange (#FFB020) */}
          <button
            type="button"
            onClick={() => onNavigateTab('inventory')}
            className="rounded-2xl border border-[#FFB020]/45 bg-[#FFB020]/10 dark:bg-gradient-to-b dark:from-[#291A08] dark:to-[#180F05] py-2.5 px-2 text-center transition-all hover:brightness-110 cursor-pointer"
          >
            <div className="text-[10px] font-black uppercase tracking-wider text-[#FFB020] dark:text-[#FFD07A]">
              NEAR EXPIRY
            </div>
            <div className="text-lg sm:text-xl font-black text-foreground mt-0.5">
              {expiringLots.length}
            </div>
          </button>

          {/* Low Stock: Neon Purple (#EA55FF / #A100FF) */}
          <button
            type="button"
            onClick={() => onNavigateTab('inventory')}
            className="rounded-2xl border border-[#8A00D4] dark:border-[#EA55FF] bg-[#EBD5FF]/70 dark:bg-gradient-to-b dark:from-[#3D0E6A] dark:to-[#1F0738] py-2.5 px-2 text-center shadow-[0_0_18px_rgba(161,0,255,0.28)] transition-all hover:brightness-110 cursor-pointer"
          >
            <div className="text-[10px] font-black uppercase tracking-wider text-[#8A00D4] dark:text-[#F3E8FF]">
              LOW STOCK
            </div>
            <div className="text-lg sm:text-xl font-black text-foreground mt-0.5">
              {lowStockMeds.length}
            </div>
          </button>
        </div>

        {/* Compact Attention List (Matches Reference Row Layout) */}
        {expiredLots.length === 0 && expiringLots.length === 0 && lowStockMeds.length === 0 ? (
          <div className="py-5 px-4 rounded-2xl bg-secondary/50 dark:bg-[#10071C] border border-border text-center">
            <CheckCircle2 className="w-6 h-6 text-[#00D6A0] mx-auto mb-1" />
            <p className="text-xs font-bold text-foreground">All Station Batches Healthy</p>
            <p className="text-[11px] text-[#81728F] dark:text-[#A18DB8] mt-0.5">
              Zero expired stock, near-expiry warnings, or low-stock medicines.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {expiredLots.slice(0, 2).map((lot) => (
              <button
                key={`exp-${lot.StockID}`}
                type="button"
                onClick={() => onNavigateTab('inventory')}
                className="w-full p-3 rounded-2xl bg-secondary/60 dark:bg-[#10071C] hover:bg-popover border border-border flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-[#FF3864]/15 text-[#FF3864] border border-[#FF3864]/35 shrink-0">
                    EXPIRED
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-black text-foreground truncate">
                      {lot.ProductName}
                    </div>
                    <div className="text-[11px] text-[#81728F] dark:text-[#A18DB8] truncate">
                      Batch {lot.BatchNumber} • Blocked from release
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <span className="text-xs font-black text-[#FF3864]">
                    {lot.Quantity} blocked
                  </span>
                  <ChevronRight className="w-4 h-4 text-[#81728F] dark:text-[#A18DB8]" />
                </div>
              </button>
            ))}

            {expiringLots.slice(0, 2).map((lot) => (
              <button
                key={`near-${lot.StockID}`}
                type="button"
                onClick={() => onNavigateTab('inventory')}
                className="w-full p-3 rounded-2xl bg-secondary/60 dark:bg-[#10071C] hover:bg-popover border border-border flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-[#FFB020]/15 text-[#FFB020] border border-[#FFB020]/35 shrink-0">
                    NEAR EXPIRY
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-black text-foreground truncate">
                      {lot.ProductName}
                    </div>
                    <div className="text-[11px] text-[#81728F] dark:text-[#A18DB8] truncate">
                      Batch {lot.BatchNumber} • {lot.DaysUntilExpiry}d left
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <span className="text-xs font-black text-[#FFB020]">
                    {lot.Quantity} left
                  </span>
                  <ChevronRight className="w-4 h-4 text-[#81728F] dark:text-[#A18DB8]" />
                </div>
              </button>
            ))}

            {lowStockMeds.slice(0, 3).map((med) => (
              <button
                key={`low-${med.id}`}
                type="button"
                onClick={() => onNavigateTab('inventory')}
                className="w-full p-3 rounded-2xl bg-secondary/60 dark:bg-[#10071C] hover:bg-popover border border-border flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-[#EBD5FF] dark:bg-[#2A1240] text-[#8A00D4] dark:text-[#F3E8FF] border border-[#8A00D4]/30 dark:border-[#D66BFF]/45 shrink-0">
                    LOW STOCK
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-black text-foreground truncate">
                      {med.name}
                    </div>
                    <div className="text-[11px] text-[#81728F] dark:text-[#A18DB8] truncate">
                      {med.batches} active batch(es)
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <span className="text-xs font-black text-[#8A00D4] dark:text-[#EA55FF]">
                    {med.qty} left
                  </span>
                  <ChevronRight className="w-4 h-4 text-[#81728F] dark:text-[#A18DB8]" />
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* ========================================================= */}
      {/* 5 & 6. PENDING STOCK REQUESTS & RECENT ACTIVITY           */}
      {/* ========================================================= */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 sm:gap-5">
        {/* SECTION 5: PENDING STOCK REQUESTS (Section 10) */}
        <section
          aria-label="Pending Stock Requests"
          className="rounded-2xl sm:rounded-3xl border border-border bg-card p-4 sm:p-5 shadow-xs flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between gap-2 mb-3.5">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-secondary dark:bg-[#2A1240] border border-border text-[#8A00D4] dark:text-[#D66BFF] flex items-center justify-center shrink-0">
                  <FileText className="w-4.5 h-4.5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm sm:text-base font-black text-foreground leading-tight">
                      Pending Stock Requests
                    </h2>
                    {openRequestsList.length > 0 && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-[#A100FF] text-white">
                        {openRequestsList.length}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#81728F] dark:text-[#A18DB8] mt-0.5">
                    Requisitions submitted to CHO Central Warehouse
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onNavigateTab('requests')}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#8A00D4] dark:text-[#D66BFF] hover:underline shrink-0 cursor-pointer"
              >
                <span>View All</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {openRequestsList.length === 0 ? (
              <div className="py-6 px-4 rounded-2xl bg-secondary/50 dark:bg-[#10071C] border border-border text-center">
                <CheckCircle2 className="w-7 h-7 text-[#00D6A0] mx-auto mb-1.5" />
                <p className="text-xs font-bold text-foreground">No Pending Stock Requests</p>
                <p className="text-[11px] text-[#81728F] dark:text-[#A18DB8] mt-0.5">
                  Your station has no stock requests awaiting review.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {openRequestsList.slice(0, 4).map((req) => (
                  <button
                    key={req.StockRequestID}
                    type="button"
                    onClick={() =>
                      onInspectRequest
                        ? onInspectRequest(req.StockRequestID)
                        : onNavigateTab('requests')
                    }
                    className="w-full p-3 rounded-2xl bg-secondary/60 dark:bg-[#10071C] hover:bg-popover border border-border flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="font-mono font-black text-xs text-[#8A00D4] dark:text-[#D66BFF] truncate">
                        {req.RequestNumber}
                      </p>
                      <p className="text-[11px] text-[#81728F] dark:text-[#A18DB8] mt-0.5">
                        {new Date(req.CreatedDate).toLocaleDateString()} • {req.ItemCount || 0} medicine(s)
                      </p>
                    </div>
                    <div className="shrink-0 flex items-center gap-1.5">
                      {getRequestStatusBadge(req.Status)}
                      <ChevronRight className="w-4 h-4 text-[#81728F] dark:text-[#A18DB8]" />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* SECTION 6: RECENT ACTIVITY (Section 11) */}
        <section
          aria-label="Recent Activity"
          className="rounded-2xl sm:rounded-3xl border border-border bg-card p-4 sm:p-5 shadow-xs flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between gap-2 mb-3.5">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-secondary dark:bg-[#2A1240] border border-border text-[#8A00D4] dark:text-[#D66BFF] flex items-center justify-center shrink-0">
                  <Clock className="w-4.5 h-4.5" />
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-black text-foreground leading-tight">
                    Recent Activity
                  </h2>
                  <p className="text-xs text-[#81728F] dark:text-[#A18DB8] mt-0.5">
                    Latest station releases, receipts &amp; requests
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onNavigateTab('reports')}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#8A00D4] dark:text-[#D66BFF] hover:underline shrink-0 cursor-pointer"
              >
                <span>View All</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {recentActivities.length === 0 ? (
              <div className="py-6 px-4 rounded-2xl bg-secondary/50 dark:bg-[#10071C] border border-border text-center">
                <Clock className="w-7 h-7 text-[#81728F] dark:text-[#A18DB8] mx-auto mb-1.5 opacity-60" />
                <p className="text-xs font-bold text-foreground">No Recent Station Activity</p>
                <p className="text-[11px] text-[#81728F] dark:text-[#A18DB8] mt-0.5">
                  Confirmed receipts, medicine releases, and stock requests will appear here.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {recentActivities.map((act) => {
                  const iconConfig =
                    act.type === 'receipt'
                      ? { Icon: CheckCircle2, cls: 'bg-[#00D6A0]/15 text-[#00D6A0] border border-[#00D6A0]/30' }
                      : act.type === 'release'
                      ? { Icon: Users, cls: 'bg-[#399BFF]/15 text-[#399BFF] border border-[#399BFF]/30' }
                      : act.type === 'reversal'
                      ? { Icon: RotateCcw, cls: 'bg-[#FF3864]/15 text-[#FF3864] border border-[#FF3864]/30' }
                      : act.type === 'incoming'
                      ? { Icon: ArrowDownToLine, cls: 'bg-[#FFB020]/15 text-[#FFB020] border border-[#FFB020]/30' }
                      : { Icon: Send, cls: 'bg-[#A100FF]/20 text-[#D66BFF] border border-[#D66BFF]/35' };
                  const ActivityIcon = iconConfig.Icon;

                  return (
                    <button
                      key={act.id}
                      type="button"
                      onClick={() => onNavigateTab(act.targetTab)}
                      className="w-full p-3 rounded-2xl bg-secondary/60 dark:bg-[#10071C] hover:bg-popover border border-border flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${iconConfig.cls}`}
                        >
                          <ActivityIcon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-foreground truncate">{act.title}</p>
                          <p className="text-[11px] text-[#81728F] dark:text-[#A18DB8] truncate">
                            {act.subtitle}
                          </p>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div
                          className={`text-xs font-black ${
                            act.isPositive
                              ? 'text-[#00D6A0]'
                              : 'text-[#8A00D4] dark:text-[#EA55FF]'
                          }`}
                        >
                          {act.qtyLabel}
                        </div>
                        <div className="text-[10px] text-[#81728F] dark:text-[#A18DB8]">
                          {formatActivityDate(act.date)}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}