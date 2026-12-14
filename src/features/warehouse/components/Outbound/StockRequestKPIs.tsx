import React from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  FileOutput,
  Clock,
  CheckCircle2,
  PackageCheck,
  Truck,
  Layers,
  AlertTriangle,
  XCircle
} from 'lucide-react';
import { API_URL, getActiveUserId } from '../../../../app/api-config';

interface StockRequestKPIsProps {
  onFilterStatus?: (status: string) => void;
  selectedStatus?: string;
}

export function StockRequestKPIs({ onFilterStatus, selectedStatus }: StockRequestKPIsProps = {}) {
  const { data: kpis, isLoading } = useQuery({
    queryKey: ['warehouse-stock-requests-kpis'],
    queryFn: async () => {
      const uid = getActiveUserId();
      const res = await fetch(`${API_URL}/api/warehouse/stock-requests/kpis`, { headers: { 'x-user-id': String(uid) } });
      if (!res.ok) throw new Error('Failed to fetch stock request KPIs');
      return res.json();
    },
    refetchInterval: 15000,
  });

  const cards = [
    {
      id: 'ALL',
      label: 'Total Requests',
      shortLabel: 'All',
      value: kpis?.totalRequests ?? 0,
      icon: FileOutput,
      tone: 'text-[#0878FF] dark:text-[#16B8FF] bg-[#0878FF]/10 border-[#0878FF]/25',
      activeRing: 'border-[#0878FF] ring-2 ring-[#0878FF]/40 bg-[#0878FF]/8',
    },
    {
      id: 'Pending',
      label: 'Pending Review',
      shortLabel: 'Pending',
      value: kpis?.pendingReview ?? 0,
      icon: Clock,
      tone: 'text-[#F5A623] bg-[#F5A623]/12 border-[#F5A623]/25',
      activeRing: 'border-[#F5A623] ring-2 ring-[#F5A623]/40 bg-[#F5A623]/8',
      highlight: (kpis?.pendingReview || 0) > 0,
    },
    {
      id: 'Awaiting Replenishment',
      label: 'Awaiting Replenish',
      shortLabel: 'Awaiting',
      value: kpis?.awaitingReplenishment ?? kpis?.stockUnavailable ?? 0,
      icon: AlertTriangle,
      tone: 'text-orange-500 bg-orange-500/12 border-orange-500/25',
      activeRing: 'border-orange-500 ring-2 ring-orange-500/40 bg-orange-500/8',
      highlight: (kpis?.awaitingReplenishment || kpis?.stockUnavailable || 0) > 0,
    },
    {
      id: 'Partially Approved',
      label: 'Partially Fulfilled',
      shortLabel: 'Partial',
      value: kpis?.partiallyApproved ?? 0,
      icon: Layers,
      tone: 'text-indigo-500 bg-indigo-500/12 border-indigo-500/25',
      activeRing: 'border-indigo-500 ring-2 ring-indigo-500/40 bg-indigo-500/8',
    },
    {
      id: 'Approved',
      label: 'Approved / Reserved',
      shortLabel: 'Approved',
      value: kpis?.approvedReserved ?? 0,
      icon: PackageCheck,
      tone: 'text-[#00C99A] bg-[#00C99A]/12 border-[#00C99A]/25',
      activeRing: 'border-[#00C99A] ring-2 ring-[#00C99A]/40 bg-[#00C99A]/8',
    },
    {
      id: 'In Transit',
      label: 'In Transit / Issued',
      shortLabel: 'In Transit',
      value: kpis?.inTransit ?? 0,
      icon: Truck,
      tone: 'text-cyan-500 bg-cyan-500/12 border-cyan-500/25',
      activeRing: 'border-cyan-500 ring-2 ring-cyan-500/40 bg-cyan-500/8',
    },
    {
      id: 'Completed',
      label: 'Fulfilled / Received',
      shortLabel: 'Received',
      value: kpis?.completed ?? 0,
      icon: CheckCircle2,
      tone: 'text-teal-500 bg-teal-500/12 border-teal-500/25',
      activeRing: 'border-teal-500 ring-2 ring-teal-500/40 bg-teal-500/8',
    },
    {
      id: 'Rejected',
      label: 'Rejected',
      shortLabel: 'Rejected',
      value: kpis?.rejected ?? 0,
      icon: XCircle,
      tone: 'text-[#F04452] bg-[#F04452]/12 border-[#F04452]/25',
      activeRing: 'border-[#F04452] ring-2 ring-[#F04452]/40 bg-[#F04452]/8',
    },
  ];

  return (
    <>
      {/* Mobile & Tablet (< lg): Compact Single-Row Horizontal Filter Strip (Saves ~370px vertical space) */}
      <div className="flex lg:hidden items-center gap-2 overflow-x-auto no-scrollbar pb-1 mb-3 -mx-0.5 px-0.5">
        {cards.map((c) => {
          const Icon = c.icon;
          const isSelected = selectedStatus === c.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => onFilterStatus && onFilterStatus(c.id)}
              className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl border bg-card shrink-0 transition-all cursor-pointer select-none shadow-2xs ${
                isSelected ? c.activeRing : 'border-border hover:border-primary/40'
              }`}
            >
              <div className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 border ${c.tone}`}>
                <Icon className="w-3.5 h-3.5" />
              </div>
              <span className="text-xs font-bold text-foreground whitespace-nowrap">
                {c.shortLabel}
              </span>
              <span className="px-1.5 py-0.5 rounded-md bg-secondary dark:bg-[#0D1B30] text-[11px] font-black text-foreground">
                {isLoading ? '…' : c.value.toLocaleString()}
              </span>
              {c.highlight && (
                <span className="w-1.5 h-1.5 rounded-full bg-[#F5A623] shrink-0" />
              )}
            </button>
          );
        })}
      </div>

      {/* Desktop (lg+): Compact 8-Column Status Cards Grid */}
      <div className="hidden lg:grid lg:grid-cols-8 gap-2.5 mb-4">
        {cards.map((c) => {
          const Icon = c.icon;
          const isSelected = selectedStatus === c.id;

          return (
            <div
              key={c.id}
              onClick={() => onFilterStatus && onFilterStatus(c.id)}
              className={`p-3 rounded-2xl bg-card border border-border shadow-xs flex flex-col justify-between transition-all select-none ${
                onFilterStatus ? 'cursor-pointer hover:border-primary/50 hover:shadow-sm active:scale-[0.99]' : ''
              } ${isSelected ? c.activeRing : ''}`}
            >
              <div className="flex items-start justify-between gap-1.5 mb-1.5">
                <span className="text-[10.5px] font-bold text-muted-foreground uppercase tracking-wider leading-tight">
                  {c.label}
                </span>
                <div className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 border ${c.tone}`}>
                  <Icon className="w-3.5 h-3.5" />
                </div>
              </div>

              <div className="flex items-baseline gap-1.5">
                <span className="text-xl font-black text-foreground">
                  {isLoading ? '...' : c.value.toLocaleString()}
                </span>
                {c.highlight && (
                  <span className="inline-flex w-2 h-2 rounded-full bg-amber-500 animate-ping" />
                )}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
