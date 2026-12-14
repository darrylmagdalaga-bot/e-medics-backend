import React, { useEffect, useState, useCallback } from 'react';
import {
  Package, TrendingUp, AlertTriangle, ArrowUpRight, ArrowDownLeft, Clock, CheckCircle2,
  Truck, FileText, ShieldAlert, ShieldCheck, Archive, RefreshCw,
  ChevronRight, ArrowRight, Building2, Pill, Layers, Boxes, Calendar, MapPin, Activity, RotateCcw
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../../../components/ui/card';
import { Button } from '../../../../components/ui/button';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { cn } from '../../../../lib/utils';
import { API_URL } from '../../../../app/api-config';
import { CountUpNumber, SpotlightCard, TiltedHeroCard } from '../../../../components/ui/react-bits';
import { getFacilityTypeBadgeInfo } from '../../../../lib/terminology';
import { WarehouseBannerIllustration } from './WarehouseBannerIllustration';

const mockWeeklyData = [
  { day: 'Mon', inbound: 400, outbound: 240 },
  { day: 'Tue', inbound: 300, outbound: 139 },
  { day: 'Wed', inbound: 200, outbound: 980 },
  { day: 'Thu', inbound: 278, outbound: 390 },
  { day: 'Fri', inbound: 189, outbound: 480 },
  { day: 'Sat', inbound: 239, outbound: 380 },
  { day: 'Sun', inbound: 349, outbound: 430 },
];

export interface WarehouseDashboardProps {
  onNavigate?: (view: string) => void;
}

interface AlertBatchRow {
  id: string;
  medicineName: string;
  batchNumber: string;
  quantityAvailable: number;
  batchCount?: number;
  daysToExpiry?: number;
  status: 'EXPIRED' | 'NEAR_EXPIRY' | 'LOW_STOCK';
}

interface ActivityTransactionRow {
  id: string;
  medicineName: string;
  transactionType: 'RECEIPT' | 'DISTRIBUTION' | 'ADJUSTMENT' | 'REVERSAL' | 'REQUEST';
  quantity: number | string;
  referenceNumber: string;
  dateTime: string;
  targetView: string;
}

export function WarehouseDashboard({ onNavigate }: WarehouseDashboardProps) {
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [metrics, setMetrics] = useState({
    totalMedicines: 0,
    totalCatalogMedicines: 0,
    totalBatches: 0,
    totalAvailableStock: 0,
    totalStockValue: 0,
    lowStockItems: 0,
    nearExpiryBatches: 0,
    expiredBatches: 0,
    pendingStockRequests: 0,
    pendingPharmacyRequests: 0,
    pendingBhwRequests: 0,
    pendingDistributionReceipts: 0,
    inboundDeliveries: 0,
  });
  const [pendingRequestList, setPendingRequestList] = useState<any[]>([]);
  const [alertRows, setAlertRows] = useState<AlertBatchRow[]>([]);
  const [recentTransactions, setRecentTransactions] = useState<ActivityTransactionRow[]>([]);

  const currentDateFormatted = new Date().toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  const navigateTo = useCallback(
    (view: string) => {
      if (onNavigate) onNavigate(view);
    },
    [onNavigate]
  );

  const fetchDashboardData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const token = sessionStorage.getItem('token') || localStorage.getItem('token');
      const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};

      const [kpisRes, invRes, medsRes, reqsRes, distRes, drRes] = await Promise.all([
        fetch(`${API_URL}/api/warehouse/inventory/kpis`, { headers }).catch(() => null),
        fetch(`${API_URL}/api/warehouse/inventory`, { headers }).catch(() => null),
        fetch(`${API_URL}/api/warehouse/medicines`, { headers }).catch(() => null),
        fetch(`${API_URL}/api/warehouse/stock-requests`, { headers }).catch(() => null),
        fetch(`${API_URL}/api/warehouse/distributions`, { headers }).catch(() => null),
        fetch(`${API_URL}/api/warehouse/delivery-receipts`, { headers }).catch(() => null),
      ]);

      const kpis = kpisRes && kpisRes.ok ? await kpisRes.json() : null;
      const inventory = invRes && invRes.ok ? await invRes.json() : [];
      const medicines = medsRes && medsRes.ok ? await medsRes.json() : [];
      const requests = reqsRes && reqsRes.ok ? await reqsRes.json() : [];
      const distributions = distRes && distRes.ok ? await distRes.json() : [];
      const receipts = drRes && drRes.ok ? await drRes.json() : [];

      const invList = Array.isArray(inventory) ? inventory : [];
      const medList = Array.isArray(medicines) ? medicines : [];
      const reqList = Array.isArray(requests) ? requests : [];
      const distList = Array.isArray(distributions) ? distributions : [];
      const drList = Array.isArray(receipts) ? receipts : [];

      const now = new Date();
      const in90Days = new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000);

      // Non-expired available stock (FEFO business rule: expired stock is blocked)
      const nonExpiredBatches = invList.filter((b: any) => {
        if (b.expiryStatus === 'Expired') return false;
        const exp = new Date(b.expiryDate);
        const qty = Number(b.quantityAvailable ?? b.quantityOnHand) || 0;
        return exp >= now && qty > 0;
      });

      const uniqueMedicines =
        kpis?.totalMedicines ||
        new Set(nonExpiredBatches.map((b: any) => b.medicineId || b.medicineName)).size ||
        new Set(invList.map((b: any) => b.medicineId || b.medicineName)).size;

      const totalAvailUnits =
        nonExpiredBatches.reduce((sum: number, b: any) => sum + (Number(b.quantityAvailable ?? b.quantityOnHand) || 0), 0) ||
        invList.reduce((sum: number, b: any) => sum + (Number(b.quantityAvailable ?? b.quantityOnHand) || 0), 0);

      const totalVal =
        kpis?.totalInventoryValue ??
        kpis?.totalStockValue ??
        invList.reduce((sum: number, b: any) => sum + (Number(b.totalValue) || 0), 0);

      const expiredBatchesList = invList.filter((b: any) => {
        if (b.expiryStatus === 'Expired') return true;
        const exp = new Date(b.expiryDate);
        return exp < now && (Number(b.quantityAvailable ?? b.quantityOnHand) || 0) > 0;
      });

      const nearExpiryBatchesList = invList.filter((b: any) => {
        if (b.expiryStatus === 'Expired') return false;
        const exp = new Date(b.expiryDate);
        return exp >= now && exp <= in90Days && (Number(b.quantityAvailable ?? b.quantityOnHand) || 0) > 0;
      });

      const lowStockBatchesList = invList.filter((b: any) => {
        if (b.expiryStatus === 'Expired') return false;
        const exp = new Date(b.expiryDate);
        const qty = Number(b.quantityAvailable ?? b.quantityOnHand) || 0;
        return exp >= now && qty > 0 && qty <= 100;
      });

      const expiredCount = kpis?.expiredBatchesCount ?? expiredBatchesList.length;
      const nearExpiryCount = kpis?.expiringSoonBatches ?? kpis?.expiringWithin90DaysCount ?? nearExpiryBatchesList.length;
      const lowStockCount = kpis?.lowStockBatches ?? kpis?.lowStockMedicinesCount ?? lowStockBatchesList.length;

      // Build Priority Alert Rows for Section 5.6
      const alertsBuilt: AlertBatchRow[] = [];
      expiredBatchesList.slice(0, 2).forEach((b: any, i: number) => {
        alertsBuilt.push({
          id: `exp-${b.id || b.batchNumber || i}`,
          medicineName: b.medicineName || 'Medicine Batch',
          batchNumber: b.batchNumber || 'LOT',
          quantityAvailable: Number(b.quantityAvailable ?? b.quantityOnHand) || 0,
          status: 'EXPIRED',
        });
      });

      nearExpiryBatchesList
        .sort((a: any, b: any) => new Date(a.expiryDate).getTime() - new Date(b.expiryDate).getTime())
        .slice(0, 2)
        .forEach((b: any, i: number) => {
          const daysLeft = Math.max(
            0,
            Math.ceil((new Date(b.expiryDate).getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
          );
          alertsBuilt.push({
            id: `near-${b.id || b.batchNumber || i}`,
            medicineName: b.medicineName || 'Medicine Batch',
            batchNumber: b.batchNumber || 'LOT',
            quantityAvailable: Number(b.quantityAvailable ?? b.quantityOnHand) || 0,
            daysToExpiry: daysLeft,
            status: 'NEAR_EXPIRY',
          });
        });

      lowStockBatchesList.slice(0, 3).forEach((b: any, i: number) => {
        const medName = b.medicineName || 'Medicine';
        const batchCountForMed = nonExpiredBatches.filter((x: any) => x.medicineName === medName).length || 1;
        alertsBuilt.push({
          id: `low-${b.id || b.batchNumber || i}`,
          medicineName: medName,
          batchNumber: b.batchNumber || 'LOT',
          quantityAvailable: Number(b.quantityAvailable ?? b.quantityOnHand) || 0,
          batchCount: batchCountForMed,
          status: 'LOW_STOCK',
        });
      });

      setAlertRows(alertsBuilt.slice(0, 5));

      const activeReqs = reqList.filter((r: any) => {
        const st = r.Status || r.status;
        return st === 'Submitted' || st === 'Pending' || st === 'Approved' || st === 'Under Review';
      });

      const pharmacyReqs = activeReqs.filter((r: any) => {
        const locId = Number(r.RequestingLocationID || r.requestingLocationId || 0);
        const fac = String(r.RequestingFacility || r.requestedByFacility || '').toLowerCase();
        return locId === 2 || fac.includes('pharmacy');
      });

      const bhwReqs = activeReqs.filter((r: any) => {
        const locId = Number(r.RequestingLocationID || r.requestingLocationId || 0);
        const fac = String(r.RequestingFacility || r.requestedByFacility || '').toLowerCase();
        return locId !== 2 && !fac.includes('pharmacy');
      });

      const pendingDist = distList.filter((d: any) => {
        const st = d.Status || d.status;
        return st === 'Issued' || st === 'Draft';
      }).length;

      setPendingRequestList(activeReqs.slice(0, 6));

      setMetrics({
        totalMedicines: uniqueMedicines || 0,
        totalCatalogMedicines: medList.length || uniqueMedicines || 0,
        totalBatches: kpis?.totalActiveBatches || nonExpiredBatches.length || invList.length || 0,
        totalAvailableStock: totalAvailUnits || 0,
        totalStockValue: Number(totalVal) || 0,
        lowStockItems: lowStockCount,
        nearExpiryBatches: nearExpiryCount,
        expiredBatches: expiredCount,
        pendingStockRequests: activeReqs.length,
        pendingPharmacyRequests: pharmacyReqs.length,
        pendingBhwRequests: bhwReqs.length,
        pendingDistributionReceipts: pendingDist,
        inboundDeliveries: drList.length,
      });

      // Build Recent Inventory Activity (Section 5.7) from real warehouse transactions
      const txList: ActivityTransactionRow[] = [];

      drList.slice(0, 2).forEach((dr: any, idx: number) => {
        const dt = dr.deliveryDate || dr.createdAt;
        txList.push({
          id: `dr-${dr.id || idx}`,
          medicineName: dr.supplierName ? `Delivery • ${dr.supplierName}` : 'Supplier Inventory Receipt',
          transactionType: 'RECEIPT',
          quantity: Number(dr.totalQuantity ?? dr.itemCount ?? 1),
          referenceNumber: dr.referenceNumber || dr.drNumber || 'DR-RECEIPT',
          dateTime: dt ? new Date(dt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Recent',
          targetView: 'receiving',
        });
      });

      distList.slice(0, 2).forEach((dist: any, idx: number) => {
        const dt = dist.DistributionDate || dist.distributionDate;
        const dest = dist.DestinationFacility || dist.destinationFacility || 'Health Facility';
        txList.push({
          id: `dist-${dist.DistributionID || dist.id || idx}`,
          medicineName: `Issued to ${dest}`,
          transactionType: 'DISTRIBUTION',
          quantity: Number(dist.TotalQuantity ?? dist.ItemCount ?? 1),
          referenceNumber: dist.DistributionNumber || dist.distributionNumber || 'DIST',
          dateTime: dt ? new Date(dt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Recent',
          targetView: 'distribution',
        });
      });

      reqList.slice(0, 2).forEach((req: any, idx: number) => {
        const dt = req.RequestDate || req.requestDate;
        const fac = req.RequestingFacility || req.requestedByFacility || 'Facility';
        txList.push({
          id: `req-${req.StockRequestID || req.id || idx}`,
          medicineName: `Request • ${fac}`,
          transactionType: 'REQUEST',
          quantity: `${req.ItemCount ?? req.itemCount ?? 1} items`,
          referenceNumber: req.RequestNumber || req.requestNumber || 'REQ',
          dateTime: dt ? new Date(dt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Recent',
          targetView: 'stock-requests',
        });
      });

      setRecentTransactions(txList.slice(0, 5));
    } catch (err: any) {
      console.error('Failed to load Warehouse Dashboard metrics:', err);
      setError('Unable to retrieve the latest warehouse data. Please try again.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  const totalAlerts = metrics.lowStockItems + metrics.nearExpiryBatches + metrics.expiredBatches;

  // Quick Actions (Section 5.2 — Following Pharmacy Portal's Quick Actions component)
  const quickActions = [
    {
      id: 'qa-receiving',
      label: 'Inventory Receipt',
      desc: 'Receive medicines & record stock',
      icon: Truck,
      primary: true,
      badge: metrics.inboundDeliveries > 0 ? `${metrics.inboundDeliveries} DR` : undefined,
      onClick: () => navigateTo('receiving'),
    },
    {
      id: 'qa-distribution',
      label: 'Stock Distribution',
      desc: 'Issue approved distributions',
      icon: ArrowUpRight,
      badge: metrics.pendingDistributionReceipts > 0 ? `${metrics.pendingDistributionReceipts}` : undefined,
      onClick: () => navigateTo('distribution'),
    },
    {
      id: 'qa-requests',
      label: 'Review Requests',
      desc: 'Pharmacy & BHW requests',
      icon: FileText,
      badge: metrics.pendingStockRequests > 0 ? `${metrics.pendingStockRequests}` : undefined,
      onClick: () => navigateTo('stock-requests'),
    },
    {
      id: 'qa-reconcile',
      label: 'Reconcile Inventory',
      desc: 'Investigate discrepancies',
      icon: ShieldCheck,
      onClick: () => navigateTo('reconciliation'),
    },
  ];

  return (
    <div className="space-y-3.5 sm:space-y-5 font-sans">
      {error && (
        <div className="p-3 rounded-xl bg-[#F04452]/10 border border-[#F04452]/30 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-[#F04452] font-semibold">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={fetchDashboardData}
            className="px-3 py-1 rounded-lg bg-[#F04452] text-white text-xs font-bold shrink-0 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* ======================================================== */}
      {/* 5.1 DASHBOARD HERO SECTION (Pharmacy Structure + Blue)   */}
      {/* ======================================================== */}
      <TiltedHeroCard
        maxTilt={2.5}
        spotlightColor="rgba(22, 184, 255, 0.16)"
        className="rounded-2xl sm:rounded-3xl border border-[#DCE5F0] dark:border-[#233A57] shadow-xs overflow-hidden bg-gradient-to-r from-[#EAF2FF] via-[#E1EEFF] to-[#D1E5FF] dark:from-[#061426] dark:via-[#0B203B] dark:to-[#0F2A4D]"
      >
        {/* Layered Electric-Blue Curved Wave SVG & Backlight (Matching Pharmacy Hero Architecture) */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden z-0">
          <div
            className="absolute right-[10%] sm:right-[15%] top-[6%] w-56 h-56 sm:w-80 sm:h-80 rounded-full blur-2xl opacity-35 dark:opacity-85"
            style={{
              background: 'radial-gradient(circle, rgba(22, 184, 255, 0.48) 0%, rgba(8, 120, 255, 0.22) 48%, transparent 72%)',
            }}
          />

          <svg
            viewBox="0 0 800 320"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="warehouseWave1Dark" x1="0%" y1="0%" x2="15%" y2="100%">
                <stop offset="0%" stopColor="#0E386B" stopOpacity="0.95" />
                <stop offset="100%" stopColor="#071B36" stopOpacity="0.98" />
              </linearGradient>
              <linearGradient id="warehouseWave1Light" x1="0%" y1="0%" x2="15%" y2="100%">
                <stop offset="0%" stopColor="#C2DEFF" stopOpacity="0.75" />
                <stop offset="100%" stopColor="#A9D1FF" stopOpacity="0.9" />
              </linearGradient>

              <linearGradient id="warehouseWave1Rim" x1="0%" y1="100%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#16B8FF" stopOpacity="0.15" />
                <stop offset="50%" stopColor="#38C7FF" stopOpacity="0.85" />
                <stop offset="100%" stopColor="#0878FF" stopOpacity="0.2" />
              </linearGradient>

              <linearGradient id="warehouseWave2Dark" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#0A284E" stopOpacity="0.96" />
                <stop offset="100%" stopColor="#051324" stopOpacity="0.99" />
              </linearGradient>
              <linearGradient id="warehouseWave2Light" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#B3D7FF" stopOpacity="0.85" />
                <stop offset="100%" stopColor="#99C8FF" stopOpacity="0.95" />
              </linearGradient>

              <linearGradient id="warehouseWave2Rim" x1="0%" y1="100%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#16B8FF" stopOpacity="0.05" />
                <stop offset="55%" stopColor="#38C7FF" stopOpacity="0.45" />
                <stop offset="100%" stopColor="#16B8FF" stopOpacity="0.15" />
              </linearGradient>
            </defs>

            {/* Light Mode Waves */}
            <g className="dark:hidden">
              <path d="M 390 320 Q 495 165 635 215 L 635 320 Z" fill="url(#warehouseWave1Light)" />
              <path
                d="M 390 320 Q 495 165 635 215"
                fill="none"
                stroke="#0878FF"
                strokeOpacity="0.25"
                strokeWidth="1.75"
              />
              <path d="M 505 320 C 585 240, 665 110, 800 68 L 800 320 Z" fill="url(#warehouseWave2Light)" />
            </g>

            {/* Dark Mode Waves */}
            <g className="hidden dark:block">
              <path d="M 390 320 Q 495 165 635 215 L 635 320 Z" fill="url(#warehouseWave1Dark)" />
              <path d="M 390 320 Q 495 165 635 215" fill="none" stroke="url(#warehouseWave1Rim)" strokeWidth="2" />
              <path d="M 505 320 C 585 240, 665 110, 800 68 L 800 320 Z" fill="url(#warehouseWave2Dark)" />
              <path d="M 505 320 C 585 240, 665 110, 800 68" fill="none" stroke="url(#warehouseWave2Rim)" strokeWidth="1.5" />
            </g>
          </svg>
        </div>

        <div className="relative z-10 flex flex-row items-stretch justify-between">
          {/* Left Column: Current Date Pill + Title + Description + Facility Status Badges */}
          <div className="flex-1 min-w-0 p-3.5 sm:p-5 lg:p-6 flex flex-col justify-center">
            <div className="mb-2 sm:mb-2.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] sm:text-xs font-bold bg-white/85 dark:bg-[#0D1B30]/90 text-[#14243B] dark:text-[#F1F6FC] border border-[#0878FF]/20 dark:border-[#16B8FF]/30 shadow-2xs shrink-0">
                <Calendar className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#0878FF] dark:text-[#16B8FF] shrink-0" />
                <span>{currentDateFormatted}</span>
              </span>
            </div>

            <h1 className="text-xl sm:text-2xl lg:text-[28px] font-black tracking-tight leading-tight text-[#14243B] dark:text-[#F1F6FC]">
              Warehouse Dashboard
            </h1>
            <p className="text-xs sm:text-sm mt-1 leading-snug max-w-lg text-[#475569] dark:text-[#9FB2CA]">
              Real-time batch inventory, Stock Request review, FEFO Stock Distribution, and Inventory Reconciliation.
            </p>

            <div className="flex flex-wrap items-center gap-2 mt-3 sm:mt-3.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] sm:text-xs font-bold bg-white/80 dark:bg-[#0D1B30]/90 text-[#14243B] dark:text-[#F1F6FC] border border-[#0878FF]/20 dark:border-[#233A57]">
                <MapPin className="w-3.5 h-3.5 text-[#0878FF] dark:text-[#16B8FF] shrink-0" />
                <span>CHO Warehouse</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] sm:text-xs font-bold bg-white/80 dark:bg-[#0D1B30]/90 text-[#14243B] dark:text-[#F1F6FC] border border-[#00C99A]/30 dark:border-[#233A57]">
                <span className="w-2 h-2 rounded-full bg-[#00C99A] shadow-[0_0_8px_#00C99A] shrink-0" />
                <span>Active</span>
              </span>
            </div>
          </div>

          {/* Right Column: Warehouse Illustration */}
          <div className="shrink-0 self-end flex items-end justify-end overflow-hidden pr-1 sm:pr-3 pt-2">
            <WarehouseBannerIllustration className="w-36 min-[380px]:w-44 sm:w-60 md:w-72 lg:w-84 h-auto max-h-32 min-[380px]:max-h-36 sm:max-h-44 md:max-h-48 object-contain object-right-bottom transition-transform duration-300 hover:scale-[1.03]" />
          </div>
        </div>
      </TiltedHeroCard>

      {/* ======================================================== */}
      {/* 5.2 QUICK ACTIONS (Following Pharmacy Portal Pattern)    */}
      {/* ======================================================== */}
      <section aria-label="Quick Actions" className="rounded-2xl sm:rounded-3xl border border-border bg-card p-3.5 sm:p-5 shadow-xs">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 className="text-sm sm:text-base font-black text-foreground tracking-tight">
            Quick Actions
          </h2>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={fetchDashboardData}
              disabled={isLoading}
              className="inline-flex items-center gap-1 text-xs font-bold text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
              title="Refresh Warehouse Data"
            >
              <RefreshCw className={cn('w-3.5 h-3.5', isLoading && 'animate-spin text-[#0878FF]')} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => navigateTo('traceability')}
              className="inline-flex items-center gap-0.5 text-xs font-bold text-[#0878FF] dark:text-[#16B8FF] hover:underline cursor-pointer"
            >
              <span>View All</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-3">
          {quickActions.map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.id}
                type="button"
                onClick={action.onClick}
                className={cn(
                  'group relative flex items-center justify-between gap-2 p-2.5 sm:p-3.5 rounded-2xl border text-left transition-all cursor-pointer min-h-[72px]',
                  action.primary
                    ? 'bg-[#EEF4FF] dark:bg-[#1B304C] border-[#0878FF] dark:border-[#16B8FF] shadow-[0_0_20px_rgba(8,120,255,0.16)]'
                    : 'bg-card hover:bg-secondary dark:hover:bg-[#1B304C] border-border hover:border-[#0878FF]/45 dark:hover:border-[#16B8FF]/45'
                )}
              >
                <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                  <div
                    className={cn(
                      'w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center shrink-0 transition-transform group-hover:scale-105',
                      action.primary
                        ? 'bg-[#0878FF] text-white shadow-xs'
                        : 'bg-[#E6F1FF] dark:bg-[#0D1B30] text-[#0878FF] dark:text-[#16B8FF] border border-[#0878FF]/20'
                    )}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="text-[11.5px] sm:text-xs font-black text-foreground leading-tight">
                        {action.label}
                      </span>
                      {action.badge && (
                        <span className="px-1.5 py-0.2 rounded-full text-[9px] font-black bg-[#0878FF] text-white shrink-0">
                          {action.badge}
                        </span>
                      )}
                    </div>
                    <p className="text-[10.5px] sm:text-[11px] text-muted-foreground mt-0.5 leading-snug line-clamp-2">
                      {action.desc}
                    </p>
                  </div>
                </div>
                <ChevronRight className="hidden sm:block w-4 h-4 text-muted-foreground group-hover:text-[#0878FF] dark:group-hover:text-[#16B8FF] group-hover:translate-x-0.5 transition-all shrink-0" />
              </button>
            );
          })}
        </div>
      </section>

      {/* ======================================================== */}
      {/* 5.3 WAREHOUSE OVERVIEW (4 Main KPI Cards)                */}
      {/* ======================================================== */}
      <section aria-label="Warehouse Overview" className="space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-sm sm:text-base font-black text-foreground tracking-tight">
            Warehouse Overview
          </h2>
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-muted-foreground">
            <TrendingUp className="w-3.5 h-3.5 text-[#0878FF] dark:text-[#16B8FF]" />
            <span>Live warehouse figures</span>
          </span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
          {/* Card 1 — Total Available Stock */}
          <SpotlightCard
            onClick={() => navigateTo('inventory')}
            spotlightColor="rgba(8, 120, 255, 0.18)"
            className="p-3.5 sm:p-4 flex items-center justify-between gap-2 hover:border-[#0878FF]/50 min-h-[112px]"
          >
            <div className="flex items-start gap-2.5 sm:gap-3 min-w-0">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#E6F1FF] dark:bg-[#1B304C] text-[#0878FF] dark:text-[#16B8FF] border border-[#0878FF]/25 flex items-center justify-center shrink-0 mt-0.5">
                <Boxes className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <span className="text-xs font-bold text-foreground block">
                  Total Available Stock
                </span>
                <div className="text-xl sm:text-2xl font-black text-foreground tracking-tight mt-0.5">
                  <CountUpNumber value={metrics.totalAvailableStock} />
                </div>
                <p className="text-[11px] text-muted-foreground mt-0.5 leading-snug">
                  {metrics.totalMedicines} Medicines • ₱{(metrics.totalStockValue / 1000).toFixed(1)}k
                </p>
                <span className="inline-flex items-center mt-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0878FF]/15 text-[#0878FF] dark:text-[#16B8FF] border border-[#0878FF]/25">
                  {metrics.totalBatches} Active Batches
                </span>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0 self-start mt-1" />
          </SpotlightCard>

          {/* Card 2 — Pending Stock Requests */}
          <SpotlightCard
            onClick={() => navigateTo('stock-requests')}
            spotlightColor="rgba(245, 166, 35, 0.18)"
            className="p-3.5 sm:p-4 flex items-center justify-between gap-2 hover:border-[#F5A623]/50 min-h-[112px]"
          >
            <div className="flex items-start gap-2.5 sm:gap-3 min-w-0">
              <div
                className={cn(
                  'w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center shrink-0 mt-0.5 border',
                  metrics.pendingStockRequests > 0
                    ? 'bg-[#F5A623]/15 text-[#F5A623] border-[#F5A623]/30'
                    : 'bg-[#00C99A]/15 text-[#00C99A] border-[#00C99A]/30'
                )}
              >
                <FileText className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <span className="text-xs font-bold text-foreground block">
                  Pending Stock Requests
                </span>
                <div className="text-xl sm:text-2xl font-black text-foreground tracking-tight mt-0.5">
                  <CountUpNumber value={metrics.pendingStockRequests} />
                </div>
                <p className="text-[11px] text-muted-foreground mt-0.5 leading-snug">
                  {metrics.pendingPharmacyRequests} Pharmacy • {metrics.pendingBhwRequests} BHW
                </p>
                {metrics.pendingStockRequests === 0 ? (
                  <span className="inline-flex items-center gap-1 mt-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#00C99A]/15 text-[#00C99A] border border-[#00C99A]/30">
                    <CheckCircle2 className="w-3 h-3" /> All Clear
                  </span>
                ) : (
                  <span className="inline-flex items-center mt-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#F5A623]/15 text-[#F5A623] border border-[#F5A623]/30">
                    {metrics.pendingStockRequests} Needs Review
                  </span>
                )}
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0 self-start mt-1" />
          </SpotlightCard>

          {/* Card 3 — Stock Distributions */}
          <SpotlightCard
            onClick={() => navigateTo('distribution')}
            spotlightColor="rgba(22, 184, 255, 0.18)"
            className="p-3.5 sm:p-4 flex items-center justify-between gap-2 hover:border-[#0878FF]/50 min-h-[112px]"
          >
            <div className="flex items-start gap-2.5 sm:gap-3 min-w-0">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#E6F1FF] dark:bg-[#1B304C] text-[#0878FF] dark:text-[#16B8FF] border border-[#0878FF]/25 flex items-center justify-center shrink-0 mt-0.5">
                <ArrowUpRight className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <span className="text-xs font-bold text-foreground block">
                  Stock Distributions
                </span>
                <div className="text-xl sm:text-2xl font-black text-foreground tracking-tight mt-0.5">
                  <CountUpNumber value={metrics.pendingDistributionReceipts} />
                </div>
                <p className="text-[11px] text-muted-foreground mt-0.5 leading-snug">
                  Awaiting receipt confirmation
                </p>
                <span className="inline-flex items-center mt-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0878FF]/15 text-[#0878FF] dark:text-[#16B8FF] border border-[#0878FF]/25">
                  {metrics.inboundDeliveries} Inventory Receipts
                </span>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0 self-start mt-1" />
          </SpotlightCard>

          {/* Card 4 — Stock & Expiry Alerts */}
          <SpotlightCard
            onClick={() => navigateTo('inventory')}
            spotlightColor="rgba(240, 68, 82, 0.18)"
            className="p-3.5 sm:p-4 flex items-center justify-between gap-2 hover:border-[#F04452]/50 min-h-[112px]"
          >
            <div className="flex items-start gap-2.5 sm:gap-3 min-w-0">
              <div
                className={cn(
                  'w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center shrink-0 mt-0.5 border',
                  metrics.expiredBatches > 0
                    ? 'bg-[#F04452]/15 text-[#F04452] border-[#F04452]/30'
                    : 'bg-[#F5A623]/15 text-[#F5A623] border-[#F5A623]/30'
                )}
              >
                <AlertTriangle className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <span className="text-xs font-bold text-foreground block">
                  Stock &amp; Expiry Alerts
                </span>
                <div className="text-xl sm:text-2xl font-black text-foreground tracking-tight mt-0.5">
                  <CountUpNumber value={totalAlerts} />
                </div>
                <p className="text-[11px] text-muted-foreground mt-0.5 leading-snug">
                  {metrics.lowStockItems} Low • {metrics.nearExpiryBatches} Near • {metrics.expiredBatches} Exp
                </p>
                {metrics.expiredBatches > 0 ? (
                  <span className="inline-flex items-center mt-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#F04452]/15 text-[#F04452] border border-[#F04452]/30">
                    {metrics.expiredBatches} Expired (Blocked)
                  </span>
                ) : totalAlerts > 0 ? (
                  <span className="inline-flex items-center mt-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#F5A623]/15 text-[#F5A623] border border-[#F5A623]/30">
                    {totalAlerts} Warning(s)
                  </span>
                ) : (
                  <span className="inline-flex items-center mt-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#00C99A]/15 text-[#00C99A] border border-[#00C99A]/30">
                    FEFO Healthy
                  </span>
                )}
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0 self-start mt-1" />
          </SpotlightCard>
        </div>
      </section>

      {/* ======================================================== */}
      {/* 5.4 SECONDARY KPI CARDS (Total Medicines & Low-Stock)    */}
      {/* ======================================================== */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
        {/* Total Medicines */}
        <SpotlightCard
          onClick={() => navigateTo('medicines')}
          spotlightColor="rgba(8, 120, 255, 0.16)"
          className="p-3 sm:p-4 text-left cursor-pointer group hover:border-[#0878FF]/50"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-[#E6F1FF] dark:bg-[#1B304C] border border-[#0878FF]/25 flex items-center justify-center text-[#0878FF] dark:text-[#16B8FF] shrink-0">
                <Pill className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <span className="text-xs font-bold text-muted-foreground block truncate">
                  Total Medicines
                </span>
                <div className="flex items-baseline gap-2">
                  <span className="text-lg sm:text-2xl font-black text-foreground">
                    <CountUpNumber value={metrics.totalMedicines} />
                  </span>
                  <span className="hidden sm:inline text-[11px] text-muted-foreground truncate">
                    ({metrics.totalCatalogMedicines} in catalog)
                  </span>
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-[#0878FF] dark:group-hover:text-[#16B8FF] group-hover:translate-x-0.5 transition-all shrink-0" />
          </div>
        </SpotlightCard>

        {/* Low-Stock Medicines */}
        <SpotlightCard
          onClick={() => navigateTo('inventory')}
          spotlightColor="rgba(245, 166, 35, 0.16)"
          className="p-3 sm:p-4 text-left cursor-pointer group hover:border-[#F5A623]/50"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-[#F5A623]/15 border border-[#F5A623]/30 flex items-center justify-center text-[#F5A623] shrink-0">
                <Layers className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <span className="text-xs font-bold text-muted-foreground block truncate">
                  Low-Stock Medicines
                </span>
                <div className="flex items-baseline gap-2">
                  <span className="text-lg sm:text-2xl font-black text-[#F5A623]">
                    <CountUpNumber value={metrics.lowStockItems} />
                  </span>
                  <span className="hidden sm:inline text-[11px] text-muted-foreground truncate">
                    At or below threshold
                  </span>
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-[#F5A623] group-hover:translate-x-0.5 transition-all shrink-0" />
          </div>
        </SpotlightCard>
      </div>

      {/* ======================================================== */}
      {/* 5.5 PENDING STOCK REQUESTS PANEL                         */}
      {/* ======================================================== */}
      <section aria-label="Pending Stock Requests" className="rounded-2xl sm:rounded-3xl border border-border bg-card p-4 sm:p-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-border">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm sm:text-base font-black text-foreground flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#F5A623]" />
                <span>Pending Stock Requests</span>
              </h2>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#00C99A]/15 text-[#00C99A] border border-[#00C99A]/30">
                <Pill className="w-3 h-3" /> {metrics.pendingPharmacyRequests} City Pharmacy
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#0878FF]/15 text-[#0878FF] dark:text-[#16B8FF] border border-[#0878FF]/30">
                <Building2 className="w-3 h-3" /> {metrics.pendingBhwRequests} Barangay Health Stations
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Facility stock requests awaiting Request Review or FEFO Stock Distribution.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigateTo('stock-requests')}
              className="rounded-xl text-xs font-bold h-8 sm:h-9 px-3 cursor-pointer"
            >
              Review Requests
              <ChevronRight className="w-3.5 h-3.5 ml-1" />
            </Button>
            <Button
              size="sm"
              onClick={() => navigateTo('distribution')}
              className="rounded-xl text-xs font-bold h-8 sm:h-9 px-3 bg-[#0878FF] hover:bg-[#0066E6] text-white cursor-pointer"
            >
              <ArrowUpRight className="w-3.5 h-3.5 mr-1" />
              Stock Distribution
            </Button>
          </div>
        </div>

        <div className="pt-3.5">
          {pendingRequestList.length === 0 ? (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-4 rounded-2xl bg-[#00C99A]/10 border border-[#00C99A]/25 text-[#00C99A]">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-5 h-5 shrink-0 text-[#00C99A]" />
                <div>
                  <p className="text-xs sm:text-sm font-black text-foreground">
                    All Facility Stock Requests Processed
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    No pending requests from City Pharmacy or Barangay Health Stations.
                  </p>
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigateTo('stock-requests')}
                className="rounded-xl text-xs font-bold h-8 cursor-pointer shrink-0"
              >
                View Request History
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {pendingRequestList.map((req: any) => {
                const reqId = req.StockRequestID || req.id;
                const reqNum = req.RequestNumber || req.requestNumber;
                const fac = req.RequestingFacility || req.requestedByFacility || 'Health Facility';
                const locId = Number(req.RequestingLocationID || req.requestingLocationId || 0);
                const status = req.Status || req.status || 'Submitted';
                const priority = req.Priority || req.priority || 'Routine';
                const itemCount = req.ItemCount ?? req.itemCount ?? 1;
                const dt = req.RequestDate || req.requestDate;
                const badgeInfo = getFacilityTypeBadgeInfo(fac, locId);

                return (
                  <div
                    key={reqId}
                    onClick={() => navigateTo(status === 'Approved' ? 'distribution' : 'stock-requests')}
                    className="p-3.5 rounded-2xl border border-border bg-secondary/40 dark:bg-[#0D1B30]/80 hover:bg-secondary dark:hover:bg-[#1B304C] hover:border-[#0878FF]/45 transition-all cursor-pointer flex flex-col justify-between gap-2.5"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-[#0878FF] dark:text-[#16B8FF]">{reqNum}</span>
                        <span className={cn('px-2 py-0.5 rounded-full text-[10px] font-bold', badgeInfo.badgeClass)}>
                          {badgeInfo.shortBadge}
                        </span>
                      </div>
                      <h4 className="text-sm font-black text-foreground truncate">{fac}</h4>
                      <p className="text-xs text-muted-foreground truncate">
                        {req.Purpose || req.purpose || 'Facility Stock Replenishment'}
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-border/70 text-[11px]">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={cn(
                            'px-2 py-0.5 rounded-full font-bold',
                            status === 'Approved'
                              ? 'bg-[#00C99A]/15 text-[#00C99A]'
                              : 'bg-[#F5A623]/15 text-[#F5A623]'
                          )}
                        >
                          {status === 'Approved' ? 'Approved • Issue Stock' : 'Needs Review'}
                        </span>
                        {priority !== 'Routine' && (
                          <span className="px-1.5 py-0.5 rounded bg-[#F04452]/15 text-[#F04452] font-bold">
                            {priority}
                          </span>
                        )}
                      </div>
                      <span className="text-muted-foreground font-semibold">
                        {itemCount} item{itemCount === 1 ? '' : 's'} • {dt ? new Date(dt).toLocaleDateString() : 'Today'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* ======================================================== */}
      {/* 5.6 INVENTORY ALERTS & FEFO + 5.7 RECENT ACTIVITY        */}
      {/* ======================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 sm:gap-5">
        {/* 5.6 Inventory Alerts & FEFO Priority */}
        <section
          aria-label="Inventory Alerts and FEFO Priority"
          className="rounded-2xl sm:rounded-3xl border border-border bg-card p-4 sm:p-5 shadow-xs flex flex-col justify-between"
        >
          <div>
            <div className="flex items-start justify-between gap-2.5 mb-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-full bg-[#F5A623]/15 text-[#F5A623] border border-[#F5A623]/30 flex items-center justify-center shrink-0 mt-0.5">
                  <AlertTriangle className="w-4.5 h-4.5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm sm:text-base font-black text-foreground leading-tight">
                    Inventory Alerts &amp; FEFO Priority
                  </h2>
                  <p className="text-xs text-muted-foreground mt-0.5 leading-snug">
                    Expired stock (blocked), near-expiry batches, and low-stock medicines.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigateTo('inventory')}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[#0878FF]/30 bg-[#EEF4FF] dark:bg-[#1B304C] text-[#0878FF] dark:text-[#16B8FF] text-xs font-bold hover:bg-[#D6EBFF] dark:hover:bg-[#0878FF]/25 transition-colors shrink-0 cursor-pointer"
              >
                <span>View Inventory</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* 3 Semantic Summary Boxes */}
            <div className="grid grid-cols-3 gap-2 mb-3.5">
              <div
                className={cn(
                  'px-3 py-2.5 rounded-xl border text-center',
                  metrics.expiredBatches > 0
                    ? 'bg-[#F04452]/10 border-[#F04452]/35 text-[#F04452]'
                    : 'bg-secondary/60 dark:bg-[#0D1B30] border-border text-muted-foreground'
                )}
              >
                <div className="text-[10px] font-bold uppercase tracking-wider">Expired</div>
                <div className="text-base sm:text-lg font-black text-foreground mt-0.5">
                  {metrics.expiredBatches}
                </div>
              </div>

              <div
                className={cn(
                  'px-3 py-2.5 rounded-xl border text-center',
                  metrics.nearExpiryBatches > 0
                    ? 'bg-[#F5A623]/10 border-[#F5A623]/35 text-[#F5A623]'
                    : 'bg-secondary/60 dark:bg-[#0D1B30] border-border text-muted-foreground'
                )}
              >
                <div className="text-[10px] font-bold uppercase tracking-wider">Near Expiry</div>
                <div className="text-base sm:text-lg font-black text-foreground mt-0.5">
                  {metrics.nearExpiryBatches}
                </div>
              </div>

              <div
                className={cn(
                  'px-3 py-2.5 rounded-xl border text-center',
                  metrics.lowStockItems > 0
                    ? 'bg-[#0878FF]/12 border-[#0878FF]/45 text-[#0878FF] dark:text-[#16B8FF] shadow-[0_0_16px_rgba(8,120,255,0.16)]'
                    : 'bg-secondary/60 dark:bg-[#0D1B30] border-border text-muted-foreground'
                )}
              >
                <div className="text-[10px] font-bold uppercase tracking-wider">Low Stock</div>
                <div className="text-base sm:text-lg font-black text-foreground mt-0.5">
                  {metrics.lowStockItems}
                </div>
              </div>
            </div>

            {/* Priority Alert Rows */}
            {alertRows.length === 0 ? (
              <div className="py-6 px-4 rounded-2xl bg-secondary/40 dark:bg-[#0D1B30]/70 border border-border text-center">
                <CheckCircle2 className="w-7 h-7 text-[#00C99A] mx-auto mb-1.5" />
                <p className="text-xs font-bold text-foreground">All Warehouse Batches Healthy &amp; Stocked</p>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Zero expired batches, near-expiry warnings, or low-stock medicines.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {alertRows.map((row) => (
                  <button
                    key={row.id}
                    type="button"
                    onClick={() => navigateTo('inventory')}
                    className="w-full p-3 rounded-2xl bg-secondary/40 dark:bg-[#0D1B30]/80 hover:bg-secondary dark:hover:bg-[#1B304C] border border-border flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={cn(
                          'px-2.5 py-1 text-[10px] font-black rounded-full uppercase shrink-0 border',
                          row.status === 'EXPIRED'
                            ? 'bg-[#F04452]/15 text-[#F04452] border-[#F04452]/30'
                            : row.status === 'NEAR_EXPIRY'
                            ? 'bg-[#F5A623]/15 text-[#F5A623] border-[#F5A623]/30'
                            : 'bg-[#0878FF]/15 text-[#0878FF] dark:text-[#16B8FF] border-[#0878FF]/30'
                        )}
                      >
                        {row.status === 'EXPIRED'
                          ? 'EXPIRED'
                          : row.status === 'NEAR_EXPIRY'
                          ? `${row.daysToExpiry}D LEFT`
                          : 'LOW STOCK'}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-black text-foreground truncate">
                          {row.medicineName}
                        </div>
                        <div className="text-[11px] text-muted-foreground truncate">
                          {row.status === 'LOW_STOCK'
                            ? `${row.batchCount || 1} active batch(es) • Batch ${row.batchNumber}`
                            : `Batch ${row.batchNumber} • ${row.status === 'EXPIRED' ? 'Blocked from FEFO allocation' : 'FEFO priority dispatch'}`}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <span
                        className={cn(
                          'text-xs font-black',
                          row.status === 'EXPIRED'
                            ? 'text-[#F04452]'
                            : row.status === 'NEAR_EXPIRY'
                            ? 'text-[#F5A623]'
                            : 'text-[#0878FF] dark:text-[#16B8FF]'
                        )}
                      >
                        {row.quantityAvailable.toLocaleString()} {row.status === 'LOW_STOCK' ? 'left' : 'units'}
                      </span>
                      <ChevronRight className="w-4 h-4 text-muted-foreground" />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* 5.7 Recent Inventory Activity */}
        <section
          aria-label="Recent Inventory Activity"
          className="rounded-2xl sm:rounded-3xl border border-border bg-card p-4 sm:p-5 shadow-xs flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between gap-2 mb-3.5">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-[#E6F1FF] dark:bg-[#1B304C] text-[#0878FF] dark:text-[#16B8FF] border border-[#0878FF]/25 flex items-center justify-center shrink-0">
                  <Activity className="w-4.5 h-4.5" />
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-black text-foreground leading-tight">
                    Recent Inventory Activity
                  </h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Latest receiving, distributions, adjustments, and reversals
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigateTo('traceability')}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#0878FF] dark:text-[#16B8FF] hover:underline shrink-0 cursor-pointer"
              >
                <span>View All</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {recentTransactions.length === 0 ? (
              <div className="py-8 px-4 rounded-2xl bg-secondary/40 dark:bg-[#0D1B30]/70 border border-border text-center">
                <FileText className="w-7 h-7 text-muted-foreground mx-auto mb-1.5 opacity-60" />
                <p className="text-xs font-bold text-foreground">No Recent Inventory Activity</p>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Warehouse receipts, distributions, and adjustments will appear here.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {recentTransactions.map((tx) => {
                  const isReceipt = tx.transactionType === 'RECEIPT';
                  const isReversal = tx.transactionType === 'REVERSAL';
                  const isAdjustment = tx.transactionType === 'ADJUSTMENT';
                  const Icon = isReceipt
                    ? ArrowDownLeft
                    : isReversal
                    ? RotateCcw
                    : isAdjustment
                    ? Clock
                    : ArrowUpRight;

                  const iconClass = isReceipt
                    ? 'bg-[#00C99A]/15 text-[#00C99A] border border-[#00C99A]/30'
                    : isReversal || isAdjustment
                    ? 'bg-[#F5A623]/15 text-[#F5A623] border border-[#F5A623]/30'
                    : 'bg-[#0878FF]/15 text-[#0878FF] dark:text-[#16B8FF] border border-[#0878FF]/30';

                  return (
                    <button
                      key={tx.id}
                      type="button"
                      onClick={() => navigateTo(tx.targetView)}
                      className="w-full p-3 rounded-2xl bg-secondary/40 dark:bg-[#0D1B30]/80 hover:bg-secondary dark:hover:bg-[#1B304C] border border-border flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className={cn('w-8 h-8 rounded-full flex items-center justify-center shrink-0', iconClass)}>
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-foreground truncate">
                            {tx.medicineName}
                          </div>
                          <div className="text-[11px] text-muted-foreground truncate">
                            {tx.transactionType} • {tx.referenceNumber}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div
                          className={cn(
                            'text-xs font-black',
                            isReceipt
                              ? 'text-[#00C99A]'
                              : isAdjustment || isReversal
                              ? 'text-[#F5A623]'
                              : 'text-[#0878FF] dark:text-[#16B8FF]'
                          )}
                        >
                          {typeof tx.quantity === 'number'
                            ? `${isReceipt ? '+' : '-'}${Math.abs(tx.quantity).toLocaleString()}`
                            : tx.quantity}
                        </div>
                        <div className="text-[10px] text-muted-foreground">
                          {tx.dateTime}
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

      {/* ======================================================== */}
      {/* 5.8 WEEKLY INVENTORY MOVEMENT VOLUME CHART               */}
      {/* ======================================================== */}
      <Card className="rounded-2xl sm:rounded-3xl border border-border bg-card shadow-xs overflow-hidden">
        <CardHeader className="p-4 sm:p-5 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border/60">
          <div>
            <CardTitle className="text-sm sm:text-base font-black text-foreground">
              Inventory Movement Volume
            </CardTitle>
            <CardDescription className="text-xs text-muted-foreground mt-0.5">
              Inbound Inventory Receipts vs Outbound Stock Distributions over the last 7 days
            </CardDescription>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#0878FF] shrink-0" />
              <span className="text-[11px] font-semibold text-muted-foreground">Receipts</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#16B8FF] shrink-0" />
              <span className="text-[11px] font-semibold text-muted-foreground">Distributions</span>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-3 sm:p-5 pt-4">
          <div className="w-full h-[210px] sm:h-[250px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={mockWeeklyData} margin={{ top: 10, right: 12, left: 4, bottom: 4 }}>
                <defs>
                  <linearGradient id="colorInbound" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0878FF" stopOpacity={0.42} />
                    <stop offset="95%" stopColor="#0878FF" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="colorOutbound" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#16B8FF" stopOpacity={0.42} />
                    <stop offset="95%" stopColor="#16B8FF" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" opacity={0.35} vertical={false} />
                <XAxis
                  dataKey="day"
                  tick={{ fill: 'var(--muted-foreground)', fontSize: 11, fontWeight: 600 }}
                  stroke="var(--border)"
                  tickLine={false}
                  axisLine={false}
                  dy={6}
                />
                <YAxis
                  tick={{ fill: 'var(--muted-foreground)', fontSize: 11, fontWeight: 600 }}
                  stroke="var(--border)"
                  tickLine={false}
                  axisLine={false}
                  width={44}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--popover)',
                    borderRadius: '12px',
                    border: '1px solid var(--border)',
                    boxShadow: '0 8px 24px rgba(0,0,0,0.35)',
                    color: 'var(--foreground)',
                  }}
                  itemStyle={{ color: 'var(--foreground)', fontWeight: 600, fontSize: '12px' }}
                  labelStyle={{ color: 'var(--muted-foreground)', marginBottom: '4px', fontSize: '12px', fontWeight: 600 }}
                />
                <Area type="monotone" dataKey="inbound" name="Inventory Receipts" stroke="#0878FF" strokeWidth={2.5} fillOpacity={1} fill="url(#colorInbound)" />
                <Area type="monotone" dataKey="outbound" name="Stock Distributions" stroke="#16B8FF" strokeWidth={2.5} fillOpacity={1} fill="url(#colorOutbound)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
