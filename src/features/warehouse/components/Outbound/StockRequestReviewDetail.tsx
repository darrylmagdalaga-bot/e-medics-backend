import React, { useState, useEffect, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Clock,
  Layers,
  ShieldCheck,
  Package,
  RefreshCw,
  Ban,
  Truck,
  Info,
  History,
  Send,
  X,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Printer,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '../../../../components/ui/button';
import { API_URL, getActiveUserId } from '../../../../app/api-config';
import { getFacilityTypeBadgeInfo } from '../../../../lib/terminology';
import { RequisitionIssueSlipModal } from '../../../../components/print/RequisitionIssueSlipModal';

interface StockRequestReviewDetailProps {
  entity: any;
  onClose?: () => void;
  onRefresh?: () => void;
}

function getWarehouseUserId(): number {
  return Number(getActiveUserId());
}

function normalizeStatus(st?: string): string {
  return String(st || '').trim().toUpperCase().replace(/\s+/g, '_');
}

function getRemainingToApprove(item: any): number {
  if (item?.RemainingToApprove !== undefined && item?.RemainingToApprove !== null) {
    return Math.max(0, Number(item.RemainingToApprove));
  }
  return Math.max(0, Number(item?.QuantityRequested || 0) - Number(item?.QuantityApproved || 0));
}

function getMaxApprovable(item: any): number {
  if (item?.MaxApprovableQuantity !== undefined && item?.MaxApprovableQuantity !== null) {
    return Math.max(0, Number(item.MaxApprovableQuantity));
  }
  return Math.min(getRemainingToApprove(item), Math.max(0, Number(item?.AvailableStock ?? 0)));
}

function formatStatusLabel(st?: string): string {
  const ns = normalizeStatus(st);
  switch (ns) {
    case 'SUBMITTED': return 'SUBMITTED';
    case 'UNDER_REVIEW': return 'UNDER REVIEW';
    case 'APPROVED': return 'APPROVED';
    case 'PARTIALLY_APPROVED': return 'PARTIALLY APPROVED';
    case 'AWAITING_REPLENISHMENT':
    case 'STOCK_UNAVAILABLE':
      return 'AWAITING REPLENISHMENT';
    case 'READY_FOR_FULFILLMENT': return 'READY FOR FULFILLMENT';
    case 'PARTIALLY_FULFILLED': return 'PARTIALLY FULFILLED';
    case 'FULFILLED': return 'FULFILLED';
    case 'REJECTED': return 'REJECTED';
    case 'CANCELLED': return 'CANCELLED';
    default: return st || 'SUBMITTED';
  }
}

export function StockRequestReviewDetail({ entity, onClose, onRefresh }: StockRequestReviewDetailProps) {
  const queryClient = useQueryClient();
  const requestId = entity?.StockRequestID || entity?.id;

  const [adminRemarks, setAdminRemarks] = useState('');
  const [isRejectMode, setIsRejectMode] = useState(false);
  const [printRisOpen, setPrintRisOpen] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');
  const [shortageNotes, setShortageNotes] = useState('');
  const [releaseRemarks, setReleaseRemarks] = useState('');
  const [releaseInputs, setReleaseInputs] = useState<Record<number, number>>({});
  const [approvalInputs, setApprovalInputs] = useState<Record<number, number>>({});
  const [showConfirmApproval, setShowConfirmApproval] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showFefoMap, setShowFefoMap] = useState(false);
  const [showAuditLog, setShowAuditLog] = useState(false);

  const { data: review, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ['warehouse-stock-request-review', requestId],
    queryFn: async () => {
      const res = await fetch(`${API_URL}/api/warehouse/stock-requests/${requestId}/review`, {
        headers: { 'x-user-id': String(getWarehouseUserId()) },
      });
      if (!res.ok) throw new Error('Failed to load stock request review details');
      return res.json();
    },
    enabled: Boolean(requestId),
  });

  useEffect(() => {
    if (review?.items) {
      const initialRelease: Record<number, number> = {};
      const initialApprove: Record<number, number> = {};
      review.items.forEach((item: any) => {
        initialRelease[item.StockRequestItemID] = Number(item.ReleasableQuantity ?? 0);
        initialApprove[item.StockRequestItemID] = Number(
          item.MaxApprovableQuantity ??
            Math.min(
              Math.max(0, Number(item.QuantityRequested || 0) - Number(item.QuantityApproved || 0)),
              Number(item.AvailableStock ?? 0)
            )
        );
      });
      setReleaseInputs(initialRelease);
      setApprovalInputs(initialApprove);
    }
    if (review?.ShortageNotes && !shortageNotes) {
      setShortageNotes(review.ShortageNotes);
    }
  }, [review]);

  const facilityBadge = useMemo(() => {
    return getFacilityTypeBadgeInfo(
      review?.RequestingFacility || entity?.RequestingFacility,
      review?.RequestingLocationID || entity?.RequestingLocationID
    );
  }, [review, entity]);

  const refreshAll = async () => {
    queryClient.invalidateQueries({ queryKey: ['warehouse-stock-requests'] });
    queryClient.invalidateQueries({ queryKey: ['warehouse-stock-requests-kpis'] });
    queryClient.invalidateQueries({ queryKey: ['warehouse-approved-requests'] });
    queryClient.invalidateQueries({ queryKey: ['warehouse-distributions'] });
    await refetch();
    if (onRefresh) onRefresh();
  };

  const handleMarkUnderReview = async () => {
    if (!requestId) return;
    setIsSubmitting(true);
    try {
      const res = await fetch(`${API_URL}/api/warehouse/stock-requests/${requestId}/under-review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-id': String(getWarehouseUserId()) },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to mark under review');
      toast.success(`Request ${data.requestNumber} marked UNDER REVIEW`);
      await refreshAll();
    } catch (err: any) {
      toast.error(err.message || 'Action failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Stage 1: Stock-backed Approval & Atomic FEFO Reservation
  const handleApproveRequest = async () => {
    if (!requestId || !review?.items) return;
    const itemApprovals = review.items
      .filter((it: any) => getRemainingToApprove(it) > 0)
      .map((it: any) => {
        const maxApp = getMaxApprovable(it);
        const qty = Math.max(0, Math.min(maxApp, Math.floor(Number(approvalInputs[it.StockRequestItemID] ?? 0))));
        return {
          stockRequestItemId: it.StockRequestItemID,
          medicineId: it.MedicineID,
          approveQuantity: qty,
        };
      });

    const totalToApprove = itemApprovals.reduce((sum: number, x: any) => sum + x.approveQuantity, 0);
    if (totalToApprove <= 0) {
      toast.error('No usable stock selected for approval. Queue request as Awaiting Replenishment instead.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch(`${API_URL}/api/warehouse/stock-requests/${requestId}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-id': String(getWarehouseUserId()) },
        body: JSON.stringify({
          adminRemarks: adminRemarks.trim() || undefined,
          itemApprovals,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Approval failed');
      toast.success(
        `Request ${data.requestNumber} ${formatStatusLabel(data.status)} (+${data.totalApprovedDelta ?? data.totalApprovedUnits} units reserved via FEFO).`
      );
      setAdminRemarks('');
      setShowConfirmApproval(false);
      await refreshAll();
    } catch (err: any) {
      toast.error(err.message || 'Approval failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Mark request as Awaiting Replenishment (zero reservations, retains unfulfilled demand)
  const handleMarkAwaitingReplenishment = async () => {
    if (!requestId) return;
    setIsSubmitting(true);
    try {
      const res = await fetch(`${API_URL}/api/warehouse/stock-requests/${requestId}/awaiting-replenishment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-id': String(getWarehouseUserId()) },
        body: JSON.stringify({
          shortageNotes: shortageNotes.trim() || 'Warehouse currently has 0 usable stock; awaiting replenishment.',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to mark Awaiting Replenishment');
      toast.success(`Request ${data.requestNumber} moved to Awaiting Replenishment.`);
      await refreshAll();
    } catch (err: any) {
      toast.error(err.message || 'Failed to mark Awaiting Replenishment');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Stage 1: Rejection with mandatory reason
  const handleRejectRequest = async () => {
    if (!requestId) return;
    if (!rejectionReason.trim()) {
      toast.error('Please enter a mandatory rejection reason.');
      return;
    }
    setIsSubmitting(true);
    try {
      const res = await fetch(`${API_URL}/api/warehouse/stock-requests/${requestId}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-id': String(getWarehouseUserId()) },
        body: JSON.stringify({ rejectionReason: rejectionReason.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Rejection failed');
      toast.success(`Request ${data.requestNumber} rejected.`);
      setIsRejectMode(false);
      setRejectionReason('');
      await refreshAll();
    } catch (err: any) {
      toast.error(err.message || 'Rejection failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Stage 1/2: Cancel prior to any release
  const handleCancelRequest = async () => {
    if (!requestId) return;
    const reason = window.prompt('Enter cancellation reason (optional):') ?? '';
    setIsSubmitting(true);
    try {
      const res = await fetch(`${API_URL}/api/warehouse/stock-requests/${requestId}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-id': String(getWarehouseUserId()) },
        body: JSON.stringify({ cancellationReason: reason }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Cancellation failed');
      toast.success(`Request ${data.requestNumber} cancelled.`);
      await refreshAll();
    } catch (err: any) {
      toast.error(err.message || 'Cancellation failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Stage 2: Scenario A Shortage / STOCK_UNAVAILABLE Note
  const handleRecordShortage = async () => {
    if (!requestId) return;
    if (!shortageNotes.trim()) {
      toast.error('Please enter a shortage or replenishment note.');
      return;
    }
    setIsSubmitting(true);
    try {
      const res = await fetch(`${API_URL}/api/warehouse/stock-requests/${requestId}/shortage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-id': String(getWarehouseUserId()) },
        body: JSON.stringify({
          shortageNotes: shortageNotes.trim(),
          markUnavailable: Boolean(review?.summary?.allOutOfStock),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to record shortage note');
      toast.success(`Shortage tracking updated (Status: ${formatStatusLabel(data.status)}).`);
      await refreshAll();
    } catch (err: any) {
      toast.error(err.message || 'Failed to record shortage note');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Stage 2: Controlled Stock Release (Scenario B / Scenario C)
  const handleControlledRelease = async () => {
    if (!requestId || !review?.items) return;

    const releasePayloadItems = review.items
      .filter((it: any) => (it.RemainingQuantity ?? 0) > 0)
      .map((it: any) => ({
        stockRequestItemId: it.StockRequestItemID,
        medicineId: it.MedicineID,
        releaseQuantity: Math.max(0, Math.floor(Number(releaseInputs[it.StockRequestItemID] ?? 0))),
      }))
      .filter((it: any) => it.releaseQuantity > 0);

    if (releasePayloadItems.length === 0) {
      toast.error('Enter at least one positive release quantity (> 0) for an item with available stock.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch(`${API_URL}/api/warehouse/stock-requests/${requestId}/release`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-id': String(getWarehouseUserId()) },
        body: JSON.stringify({
          remarks: releaseRemarks.trim() || undefined,
          items: releasePayloadItems,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Stock release failed');

      toast.success(
        `Issued Distribution ${data.distributionNumber} (${data.totalReleasedNow} units). Remaining unfulfilled: ${data.totalRemainingOverall}.`
      );
      setReleaseRemarks('');
      await refreshAll();
    } catch (err: any) {
      toast.error(err.message || 'Controlled stock release failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex flex-col">
        <div className="p-4 sm:p-5 border-b border-border flex items-center justify-between bg-muted/20">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/15 text-primary flex items-center justify-center shrink-0">
              <ClipboardCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-foreground">Stock Request Details</h3>
              <p className="text-xs text-muted-foreground">Loading live Warehouse availability...</p>
            </div>
          </div>
          {onClose && (
            <button onClick={onClose} className="p-2 hover:bg-muted rounded-full transition-colors">
              <X className="w-5 h-5 text-muted-foreground" />
            </button>
          )}
        </div>
        <div className="p-12 text-center text-muted-foreground space-y-3">
          <RefreshCw className="w-7 h-7 animate-spin mx-auto text-primary" />
          <p className="text-sm font-semibold">Checking Central Warehouse inventory &amp; FEFO eligibility...</p>
        </div>
      </div>
    );
  }

  if (isError || !review) {
    return (
      <div className="flex flex-col">
        <div className="p-4 sm:p-5 border-b border-border flex items-center justify-between bg-muted/20">
          <h3 className="text-base sm:text-lg font-bold text-foreground">Stock Request Details</h3>
          {onClose && (
            <button onClick={onClose} className="p-2 hover:bg-muted rounded-full transition-colors">
              <X className="w-5 h-5 text-muted-foreground" />
            </button>
          )}
        </div>
        <div className="p-8 sm:p-10 text-center space-y-3">
          <AlertTriangle className="w-9 h-9 mx-auto text-destructive" />
          <h4 className="font-bold text-sm text-foreground">Failed to Load Stock Request Details</h4>
          <p className="text-xs text-muted-foreground">Could not calculate live stock availability. Please retry.</p>
          <Button onClick={() => refetch()} variant="outline" size="sm">
            Retry
          </Button>
        </div>
      </div>
    );
  }

  const ns = normalizeStatus(review.Status);
  const s = review.summary || {};
  const isAwaitingReplenishment = ['AWAITING_REPLENISHMENT', 'STOCK_UNAVAILABLE'].includes(ns);
  const isApprovedStage = [
    'APPROVED',
    'PARTIALLY_APPROVED',
    'READY_FOR_FULFILLMENT',
    'PARTIALLY_FULFILLED',
    'PARTIALLY_RECEIVED',
    'READY_FOR_ISSUANCE',
  ].includes(ns);
  const isFulfilled = ['FULFILLED', 'COMPLETED', 'RECEIVED'].includes(ns);
  const isRejectedOrCancelled = ['REJECTED', 'CANCELLED'].includes(ns);

  const requesterDisplay = review.RequestedByName || review.RequesterName || 'Pharmacy Staff';
  const rawFacility = String(review.RequestingFacility || '').trim();
  const facilityDisplay =
    !rawFacility || rawFacility.toLowerCase() === requesterDisplay.trim().toLowerCase()
      ? facilityBadge.typeLabel
      : rawFacility;

  const hasAnyFefo = (review.items || []).some(
    (it: any) => Array.isArray(it.FEFOProposals) && it.FEFOProposals.length > 0
  );

  const totalProposedInput = (review.items || []).reduce((sum: number, it: any) => {
    if ((it.RemainingQuantity ?? 0) <= 0) return sum;
    return sum + Math.max(0, Math.floor(Number(releaseInputs[it.StockRequestItemID] ?? 0)));
  }, 0);

  const totalProposedApproval = (review.items || []).reduce((sum: number, it: any) => {
    const remApp = getRemainingToApprove(it);
    if (remApp <= 0) return sum;
    const maxApp = getMaxApprovable(it);
    return sum + Math.max(0, Math.min(maxApp, Math.floor(Number(approvalInputs[it.StockRequestItemID] ?? maxApp))));
  }, 0);

  const summaryTotalRemainingToApprove =
    s.totalRemainingToApprove !== undefined && s.totalRemainingToApprove !== null
      ? Number(s.totalRemainingToApprove)
      : (review.items || []).reduce((sum: number, it: any) => sum + getRemainingToApprove(it), 0);

  const summaryTotalApprovableNow =
    s.totalApprovableNow !== undefined && s.totalApprovableNow !== null
      ? Number(s.totalApprovableNow)
      : (review.items || []).reduce((sum: number, it: any) => sum + getMaxApprovable(it), 0);

  const statusPillClass = isFulfilled
    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
    : isAwaitingReplenishment
      ? 'bg-orange-500/15 text-orange-600 dark:text-orange-400 border-orange-500/30'
      : ['PARTIALLY_APPROVED', 'PARTIALLY_FULFILLED'].includes(ns)
        ? 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border-indigo-500/30'
        : isApprovedStage
          ? 'bg-primary/15 text-primary border-primary/30'
          : isRejectedOrCancelled
            ? 'bg-destructive/15 text-destructive border-destructive/30'
            : 'bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30';

  const priorityPillClass =
    review.Priority === 'Emergency'
      ? 'bg-destructive/15 text-destructive border-destructive/20'
      : review.Priority === 'Urgent'
        ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/20'
        : 'bg-muted text-muted-foreground border-border';

  return (
    <div className="flex flex-col max-h-[94vh] sm:max-h-[90vh] overflow-hidden">
      {/* Sticky Modal Header (Pharmacy structure, Warehouse theme) */}
      <div className="p-4 sm:px-6 sm:py-5 border-b border-border flex items-start sm:items-center justify-between gap-3 bg-muted/20 shrink-0">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-primary text-primary-foreground flex items-center justify-center shadow-lg shadow-primary/20 shrink-0 mt-0.5 sm:mt-0">
            <ClipboardCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <h3 className="text-base sm:text-lg font-black font-mono text-foreground tracking-tight truncate">
                {review.RequestNumber}
              </h3>
              <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${statusPillClass}`}>
                {formatStatusLabel(review.Status)}
              </span>
              <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${priorityPillClass}`}>
                {review.Priority}
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5 truncate">
              {facilityDisplay} • By <span className="font-semibold text-foreground">{requesterDisplay}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setPrintRisOpen(true)}
            title="Print Requisition and Issue Slip (RIS)"
            className="px-2.5 py-1.5 hover:bg-muted rounded-xl border border-border transition-colors text-foreground text-xs font-semibold inline-flex items-center gap-1.5 mr-1 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5 text-primary" />
            <span className="hidden sm:inline">Print RIS</span>
          </button>
          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            title="Refresh live stock availability"
            className="p-2 hover:bg-muted rounded-full transition-colors text-muted-foreground hover:text-foreground"
          >
            <RefreshCw className={`w-4 h-4 ${isFetching ? 'animate-spin text-primary' : ''}`} />
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-2 hover:bg-muted rounded-full transition-colors text-muted-foreground hover:text-foreground"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="p-4 sm:p-6 overflow-y-auto custom-scrollbar space-y-5 flex-1">
        {/* Section 1: Request Information (Compact 4-field strip + contextual alerts) */}
        <div className="space-y-2.5">
          <div className="text-[11px] font-bold text-primary uppercase tracking-wider flex items-center gap-2">
            <span className="w-5 h-5 rounded-full bg-primary/15 text-primary flex items-center justify-center font-bold text-[10px]">
              1
            </span>
            Request Information
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-muted/20 p-3.5 sm:p-4 rounded-2xl border border-border text-xs">
            <div className="min-w-0">
              <span className="text-[10px] uppercase font-bold text-muted-foreground block">Requesting Facility</span>
              <span className="font-semibold text-foreground block truncate mt-0.5">{facilityDisplay}</span>
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-muted-foreground block">Date Requested</span>
              <span className="font-semibold text-foreground block mt-0.5">
                {review.RequestDate ? new Date(review.RequestDate).toLocaleDateString() : '—'}
              </span>
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-muted-foreground block">Required By</span>
              <span className="font-semibold text-foreground block mt-0.5">
                {review.RequiredDate ? new Date(review.RequiredDate).toLocaleDateString() : 'Standard'}
              </span>
            </div>
            <div className="min-w-0">
              <span className="text-[10px] uppercase font-bold text-muted-foreground block">Purpose</span>
              <span className="font-semibold text-foreground block truncate mt-0.5" title={review.Purpose || ''}>
                {review.Purpose || '—'}
              </span>
            </div>
          </div>

          {/* Contextual Alert Callouts (rendered only when present) */}
          {review.Remarks && (
            <div className="p-2.5 rounded-xl bg-muted/30 border border-border/70 text-xs text-muted-foreground">
              <span className="font-bold text-foreground">Requester Note:</span> {review.Remarks}
            </div>
          )}

          {review.ApprovedByName && !isRejectedOrCancelled && (
            <div className="p-2.5 rounded-xl bg-primary/5 border border-primary/20 text-xs text-primary flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>
                Approved by <strong>{review.ApprovedByName}</strong>
                {review.AdminRemarks ? ` — "${review.AdminRemarks}"` : ''}
              </span>
            </div>
          )}

          {review.RejectionReason && (
            <div className="p-2.5 rounded-xl bg-destructive/10 border border-destructive/20 text-xs text-destructive flex items-start gap-2">
              <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                <strong>Rejected{review.RejectedByName ? ` by ${review.RejectedByName}` : ''}:</strong>{' '}
                {review.RejectionReason}
              </span>
            </div>
          )}

          {review.ShortageNotes && (
            <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-700 dark:text-amber-300 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                <strong>Shortage Note:</strong> {review.ShortageNotes}
              </span>
            </div>
          )}
        </div>

        {/* Section 2: Medicine Line Items (Desktop Table + Mobile Cards) */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="text-[11px] font-bold text-primary uppercase tracking-wider flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-primary/15 text-primary flex items-center justify-center font-bold text-[10px]">
                2
              </span>
              Medicine Line Items ({review.items?.length || 0})
            </div>

            {hasAnyFefo && (
              <button
                type="button"
                onClick={() => setShowFefoMap((v) => !v)}
                className="text-[11px] font-semibold text-primary hover:underline flex items-center gap-1"
              >
                <Layers className="w-3.5 h-3.5" />
                {showFefoMap ? 'Hide FEFO Batches' : 'View FEFO Batches'}
              </button>
            )}
          </div>

          <div className="rounded-2xl border border-border overflow-hidden bg-muted/10">
            {/* Desktop Header */}
            <div className="hidden sm:grid grid-cols-12 gap-2 px-4 py-2.5 bg-muted/40 border-b border-border text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
              <div className="col-span-5">Medicine</div>
              <div className="col-span-1 text-center">Req</div>
              <div className="col-span-1 text-center">Appr</div>
              <div className="col-span-1 text-center">Rel</div>
              <div className="col-span-2 text-center">WH Stock</div>
              <div className="col-span-2 text-right">
                {isApprovedStage && !isFulfilled ? 'Release Qty' : 'Status'}
              </div>
            </div>

            <div className="divide-y divide-border/60">
              {(review.items || []).map((item: any) => {
                const maxReleaseAllowed = Math.min(item.RemainingQuantity ?? 0, item.ReleasableQuantity ?? 0);
                const maxApproveAllowed = getMaxApprovable(item);
                const remainingToApprove = getRemainingToApprove(item);
                const currentReleaseInput = releaseInputs[item.StockRequestItemID] ?? 0;
                const currentApproveInput = approvalInputs[item.StockRequestItemID] ?? maxApproveAllowed;
                const avail = Number(item.AvailableStock ?? 0);
                const reservedForThis = Number(item.ReservedForThisRequest ?? 0);
                const shortage = Math.max(0, Number(item.ShortageQuantity ?? 0));
                const rem = Number(item.RemainingQuantity ?? 0);
                const extraHold = Number(item.ReservedStock ?? 0) + Number(item.UnavailableQuantity ?? 0);
                const showApproveEditor = Boolean(s.canApprove && remainingToApprove > 0 && !isRejectedOrCancelled && !isFulfilled);

                const stockBadge =
                  avail === 0 && reservedForThis === 0
                    ? { label: '0 (Out)', cls: 'bg-destructive/15 text-destructive border-destructive/20' }
                    : shortage > 0
                      ? { label: `${avail} Avail (Short: ${shortage})`, cls: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/20' }
                      : { label: `${avail} Ready`, cls: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/20' };

                const handleQtyChange = (valStr: string) => {
                  const val = Math.max(0, Math.min(maxReleaseAllowed, Math.floor(Number(valStr) || 0)));
                  setReleaseInputs((prev) => ({ ...prev, [item.StockRequestItemID]: val }));
                };

                const handleApproveQtyChange = (valStr: string) => {
                  const val = Math.max(0, Math.min(maxApproveAllowed, Math.floor(Number(valStr) || 0)));
                  setApprovalInputs((prev) => ({ ...prev, [item.StockRequestItemID]: val }));
                };

                return (
                  <div key={item.StockRequestItemID} className="p-3.5 sm:px-4 sm:py-3 hover:bg-muted/20 transition-colors">
                    {/* Mobile Card Layout */}
                    <div className="sm:hidden space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-foreground flex items-center gap-1.5">
                            <Package className="w-3.5 h-3.5 text-primary shrink-0" />
                            <span className="truncate">{item.ProductName}</span>
                          </div>
                          <p className="text-[11px] text-muted-foreground mt-0.5">
                            {[item.Dosage, item.Form, item.UnitName].filter(Boolean).join(' • ')}
                          </p>
                        </div>
                        <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${stockBadge.cls}`}>
                          WH: {stockBadge.label}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-center bg-muted/30 rounded-xl p-2 text-xs">
                        <div>
                          <span className="text-[9px] uppercase font-bold text-muted-foreground block">Requested</span>
                          <span className="font-mono font-bold text-foreground">{item.QuantityRequested}</span>
                        </div>
                        <div>
                          <span className="text-[9px] uppercase font-bold text-muted-foreground block">Approved</span>
                          <span className="font-mono font-bold text-foreground">
                            {item.QuantityApproved > 0 ? item.QuantityApproved : '0'}
                          </span>
                        </div>
                        <div>
                          <span className="text-[9px] uppercase font-bold text-muted-foreground block">Released</span>
                          <span className="font-mono font-bold text-primary">{item.QuantityReleased ?? 0}</span>
                        </div>
                      </div>

                      {showApproveEditor && (
                        <div className="flex items-center justify-between gap-3 pt-1">
                          <label className="text-xs font-semibold text-foreground">
                            Approve Qty <span className="text-[11px] text-muted-foreground font-normal">(Max {maxApproveAllowed})</span>
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={maxApproveAllowed}
                            disabled={maxApproveAllowed === 0 || isSubmitting}
                            value={currentApproveInput}
                            onChange={(e) => handleApproveQtyChange(e.target.value)}
                            className="w-24 px-2.5 py-1.5 text-right font-mono font-bold text-sm rounded-xl border border-input bg-background focus:outline-none focus:ring-2 focus:ring-primary/40 disabled:opacity-50"
                          />
                        </div>
                      )}

                      {s.canRelease && isApprovedStage && !isFulfilled && rem > 0 && (
                        <div className="flex items-center justify-between gap-3 pt-1">
                          <label className="text-xs font-semibold text-foreground">
                            Release Now <span className="text-[11px] text-muted-foreground font-normal">(Max {maxReleaseAllowed})</span>
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={maxReleaseAllowed}
                            disabled={maxReleaseAllowed === 0 || isSubmitting}
                            value={currentReleaseInput}
                            onChange={(e) => handleQtyChange(e.target.value)}
                            className="w-24 px-2.5 py-1.5 text-right font-mono font-bold text-sm rounded-xl border border-input bg-background focus:outline-none focus:ring-2 focus:ring-primary/40 disabled:opacity-50"
                          />
                        </div>
                      )}
                    </div>

                    {/* Desktop 12-Col Row Layout */}
                    <div className="hidden sm:grid grid-cols-12 gap-2 items-center text-xs">
                      <div className="col-span-5 min-w-0">
                        <div className="font-bold text-foreground truncate">{item.ProductName}</div>
                        <div className="text-[11px] text-muted-foreground truncate">
                          {[item.Dosage, item.Form, item.UnitName].filter(Boolean).join(' • ')}
                          {reservedForThis > 0 && (
                            <span className="ml-1.5 text-emerald-600 dark:text-emerald-400 font-semibold">
                              • Reserved: {reservedForThis}u
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="col-span-1 text-center font-mono font-bold text-foreground">
                        {item.QuantityRequested}
                      </div>
                      <div className="col-span-1 text-center font-mono font-bold text-foreground">
                        {item.QuantityApproved > 0 ? item.QuantityApproved : '0'}
                      </div>
                      <div className="col-span-1 text-center font-mono font-bold text-primary">
                        {item.QuantityReleased ?? 0}
                      </div>
                      <div className="col-span-2 text-center">
                        <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold border ${stockBadge.cls}`}>
                          {stockBadge.label}
                        </span>
                        {extraHold > 0 && (
                          <div className="text-[9px] text-muted-foreground mt-0.5">
                            {item.ReservedStock > 0 ? `Res: ${item.ReservedStock}` : ''}
                            {item.ReservedStock > 0 && item.UnavailableQuantity > 0 ? ' • ' : ''}
                            {item.UnavailableQuantity > 0 ? `Exp/Dmg: ${item.UnavailableQuantity}` : ''}
                          </div>
                        )}
                      </div>
                      <div className="col-span-2 flex justify-end items-center">
                        {showApproveEditor ? (
                          <div className="flex items-center gap-1.5" title="Approval quantity (capped by available unreserved stock)">
                            <input
                              type="number"
                              min={0}
                              max={maxApproveAllowed}
                              disabled={maxApproveAllowed === 0 || isSubmitting}
                              value={currentApproveInput}
                              onChange={(e) => handleApproveQtyChange(e.target.value)}
                              aria-label={`Approve quantity for ${item.ProductName}`}
                              className="w-16 px-2 py-1 text-right font-mono font-bold text-xs rounded-lg border border-input bg-background focus:outline-none focus:ring-2 focus:ring-primary/40 disabled:opacity-50"
                            />
                            <span className="text-[10px] text-muted-foreground font-mono">/{remainingToApprove}</span>
                          </div>
                        ) : s.canRelease && isApprovedStage && !isFulfilled && rem > 0 ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              min={0}
                              max={maxReleaseAllowed}
                              disabled={maxReleaseAllowed === 0 || isSubmitting}
                              value={currentReleaseInput}
                              onChange={(e) => handleQtyChange(e.target.value)}
                              aria-label={`Release quantity for ${item.ProductName}`}
                              className="w-16 px-2 py-1 text-right font-mono font-bold text-xs rounded-lg border border-input bg-background focus:outline-none focus:ring-2 focus:ring-primary/40 disabled:opacity-50"
                            />
                            <span className="text-[10px] text-muted-foreground font-mono">/{rem}</span>
                          </div>
                        ) : rem === 0 && (item.QuantityReleased ?? 0) > 0 && remainingToApprove === 0 ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="w-3 h-3" /> Complete
                          </span>
                        ) : shortage > 0 ? (
                          <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400">
                            Shortage: {shortage}
                          </span>
                        ) : (
                          <span className="text-[10px] font-semibold text-muted-foreground">
                            {isRejectedOrCancelled ? 'Closed' : 'Ready'}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Optional FEFO Batch Preview (collapsed by default) */}
                    {showFefoMap && item.FEFOProposals && item.FEFOProposals.length > 0 && (
                      <div className="mt-2.5 pt-2 border-t border-border/50 flex flex-wrap gap-1.5">
                        {item.FEFOProposals.map((b: any, idx: number) => (
                          <span
                            key={b.inventoryId || b.WarehouseInventoryID || `${item.StockRequestItemID}-${idx}`}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-primary/10 border border-primary/20 text-[10px] text-foreground"
                          >
                            <Layers className="w-3 h-3 text-primary" />
                            <span className="font-mono font-bold">{b.batchNumber || b.BatchNumber}</span>
                            <span className="text-muted-foreground">
                              Exp {(b.expiryDate || b.ExpiryDate) ? new Date(b.expiryDate || b.ExpiryDate).toLocaleDateString() : 'N/A'}
                            </span>
                            <span className="font-bold text-primary">→ {b.allocatedQuantity ?? b.AllocatedQuantity}u</span>
                            {b.isReservedForThisRequest && (
                              <span className="px-1 rounded bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 font-bold">Reserved</span>
                            )}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Section 3: Summary & Decision Controls (3-tile Pharmacy summary rhythm) */}
        <div className="space-y-3">
          <div className="text-[11px] font-bold text-primary uppercase tracking-wider flex items-center gap-2">
            <span className="w-5 h-5 rounded-full bg-primary/15 text-primary flex items-center justify-center font-bold text-[10px]">
              3
            </span>
            Summary &amp; Decision
          </div>

          <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
            <div className="p-3 sm:p-4 rounded-2xl bg-muted/20 border border-border">
              <div className="text-[10px] font-bold text-muted-foreground uppercase">
                {isApprovedStage ? 'Remaining' : 'Requested'}
              </div>
              <div className="text-base sm:text-lg font-black text-foreground mt-0.5">
                {(isApprovedStage ? s.totalRemaining : s.totalRequested) ?? 0}{' '}
                <span className="text-xs font-medium text-muted-foreground">units</span>
              </div>
              {isApprovedStage && (s.totalReleased ?? 0) > 0 && (
                <div className="text-[10px] text-muted-foreground mt-0.5">
                  Released: {s.totalReleased} / {s.totalApproved}
                </div>
              )}
            </div>

            <div className="p-3 sm:p-4 rounded-2xl bg-primary/5 border border-primary/20">
              <div className="text-[10px] font-bold text-primary uppercase">WH Available</div>
              <div
                className={`text-base sm:text-lg font-black mt-0.5 ${
                  (s.totalAvailable ?? 0) === 0
                    ? 'text-destructive'
                    : (s.totalShortage ?? 0) > 0
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {s.totalAvailable ?? 0} <span className="text-xs font-medium opacity-75">units</span>
              </div>
              {((s.totalReservedStock ?? 0) > 0 || (s.totalUnavailableStock ?? 0) > 0) && (
                <div className="text-[10px] text-muted-foreground mt-0.5 truncate">
                  {s.totalReservedStock > 0 ? `Res: ${s.totalReservedStock}` : ''}
                  {s.totalReservedStock > 0 && s.totalUnavailableStock > 0 ? ' • ' : ''}
                  {s.totalUnavailableStock > 0 ? `Unavail: ${s.totalUnavailableStock}` : ''}
                </div>
              )}
            </div>

            <div
              className={`p-3 sm:p-4 rounded-2xl border ${
                (s.totalShortage ?? 0) > 0
                  ? 'bg-amber-500/5 border-amber-500/20'
                  : 'bg-muted/20 border-border'
              }`}
            >
              <div className="text-[10px] font-bold text-muted-foreground uppercase">
                {(s.totalShortage ?? 0) > 0 ? 'Shortage' : s.canApprove ? 'Approvable' : 'Releasable'}
              </div>
              <div
                className={`text-base sm:text-lg font-black mt-0.5 ${
                  (s.totalShortage ?? 0) > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-foreground'
                }`}
              >
                {(s.totalShortage ?? 0) > 0
                  ? `${s.totalShortage}`
                  : s.canApprove
                    ? s.totalApprovableNow ?? 0
                    : s.totalReleasable ?? 0}{' '}
                <span className="text-xs font-medium opacity-75">units</span>
              </div>
            </div>
          </div>

          {/* Replenishment Arrived Alert Banner */}
          {s.isAwaitingReplenishment && s.replenishmentReady && !isRejectedOrCancelled && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-700 dark:text-emerald-300 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                <strong>Replenishment Arrived:</strong> Warehouse inventory now has eligible unreserved stock (
                {s.totalApprovableNow} units approvable). Review quantities below and confirm approval to reserve FEFO
                batches.
              </span>
            </div>
          )}

          {/* Zero-Stock Protection Notice */}
          {s.allOutOfStock && !isFulfilled && !isRejectedOrCancelled && (
            <div className="space-y-2.5">
              <div className="p-3 rounded-xl bg-orange-500/10 border border-orange-500/25 text-xs text-orange-700 dark:text-orange-300 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  <strong>Zero Stock Protection Active:</strong> Warehouse currently has 0 eligible unreserved stock.
                  Request approval is disabled to prevent phantom approvals or negative balances.{' '}
                  {isAwaitingReplenishment
                    ? 'This request is queued as Awaiting Replenishment until a Delivery Receipt restores inventory.'
                    : 'Move this request to Awaiting Replenishment until supplier stock is received.'}
                </span>
              </div>

              {isRejectMode ? (
                <div className="p-3 rounded-xl bg-destructive/5 border border-destructive/20 space-y-2">
                  <label className="text-xs font-bold text-destructive block">
                    Rejection Reason *
                  </label>
                  <input
                    type="text"
                    value={rejectionReason}
                    onChange={(e) => setRejectionReason(e.target.value)}
                    placeholder="Enter mandatory reason for rejecting this request..."
                    autoFocus
                    className="w-full px-3.5 py-2 text-xs bg-background border border-destructive/40 rounded-xl focus:outline-none focus:ring-2 focus:ring-destructive/40"
                  />
                </div>
              ) : (
                <div>
                  <label className="text-xs font-bold text-foreground block mb-1">
                    Replenishment / Shortage Notes (Optional)
                  </label>
                  <input
                    type="text"
                    value={shortageNotes}
                    onChange={(e) => setShortageNotes(e.target.value)}
                    placeholder="e.g. Awaiting supplier PO delivery batch for this medicine..."
                    className="w-full px-3.5 py-2 text-xs bg-background border border-orange-500/30 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500/40"
                  />
                </div>
              )}
            </div>
          )}

          {/* Stage 1 Decision Note / Input (when stock IS available to approve) */}
          {s.canApprove && !isRejectedOrCancelled && (
            <div className="space-y-2.5">
              <div className="p-3 rounded-xl bg-primary/5 border border-primary/20 text-xs text-muted-foreground flex items-start gap-2">
                <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                <span>
                  {s.canPartialApprove
                    ? `Partial Stock Available: Only ${summaryTotalApprovableNow} of ${summaryTotalRemainingToApprove} remaining requested unit(s) can be approved now. Remaining units stay unfulfilled for future replenishment.`
                    : 'Stock-Backed Approval: Confirming reserves eligible FEFO batches exclusively for this request. Physical stock deduction & dispatch occur in Stage 2 (Release).'}
                </span>
              </div>

              {!isRejectMode ? (
                <div>
                  <label className="text-xs font-bold text-foreground block mb-1">
                    Admin Remarks (Optional)
                  </label>
                  <input
                    type="text"
                    value={adminRemarks}
                    onChange={(e) => setAdminRemarks(e.target.value)}
                    placeholder="e.g. Approved for Pharmacy/BHW replenishment"
                    className="w-full px-3.5 py-2.5 text-xs bg-background border border-input rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/40"
                  />
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-destructive/5 border border-destructive/20 space-y-2">
                  <label className="text-xs font-bold text-destructive block">
                    Rejection Reason *
                  </label>
                  <input
                    type="text"
                    value={rejectionReason}
                    onChange={(e) => setRejectionReason(e.target.value)}
                    placeholder="Enter mandatory reason for rejecting this request..."
                    autoFocus
                    className="w-full px-3.5 py-2 text-xs bg-background border border-destructive/40 rounded-xl focus:outline-none focus:ring-2 focus:ring-destructive/40"
                  />
                </div>
              )}

              {/* Approval Confirmation Summary Preview */}
              {showConfirmApproval && !isRejectMode && (
                <div className="p-4 rounded-2xl border-2 border-primary/40 bg-primary/5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="text-xs font-black uppercase tracking-wider text-primary flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4" />
                      Confirm Approval &amp; FEFO Stock Reservation
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowConfirmApproval(false)}
                      className="text-xs font-semibold text-muted-foreground hover:text-foreground"
                    >
                      Edit Quantities
                    </button>
                  </div>
                  <div className="divide-y divide-border/60 rounded-xl bg-card border border-border text-xs">
                    {(review.items || [])
                      .filter((it: any) => getRemainingToApprove(it) > 0)
                      .map((it: any) => {
                        const approveNow = Math.max(
                          0,
                          Math.min(
                            getMaxApprovable(it),
                            Math.floor(Number(approvalInputs[it.StockRequestItemID] ?? getMaxApprovable(it)))
                          )
                        );
                        const stillUnfulfilled = Math.max(
                          0,
                          Number(it.QuantityRequested || 0) - (Number(it.QuantityApproved || 0) + approveNow)
                        );
                        return (
                          <div key={it.StockRequestItemID} className="p-2.5 flex items-center justify-between gap-2">
                            <span className="font-bold text-foreground truncate">{it.ProductName}</span>
                            <div className="flex items-center gap-3 shrink-0 font-mono text-[11px]">
                              <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                                Approve: {approveNow}u
                              </span>
                              <span className={stillUnfulfilled > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-muted-foreground'}>
                                Unfulfilled: {stillUnfulfilled}u
                              </span>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setShowConfirmApproval(false)}
                      disabled={isSubmitting}
                    >
                      Back
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleApproveRequest}
                      disabled={isSubmitting || totalProposedApproval <= 0}
                      className="bg-primary hover:bg-primary/90 text-primary-foreground font-bold"
                    >
                      <CheckCircle2 className="w-4 h-4 mr-1.5" />
                      {isSubmitting ? 'Reserving...' : `Confirm & Reserve ${totalProposedApproval} Unit(s)`}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Stage 2 Release Input */}
          {s.canRelease && isApprovedStage && !isFulfilled && !isRejectedOrCancelled && (
            <div className="space-y-2.5">
              <div>
                <label className="text-xs font-bold text-foreground block mb-1">
                  Dispatch / Release Remarks (Optional)
                </label>
                <input
                  type="text"
                  value={releaseRemarks}
                  onChange={(e) => setReleaseRemarks(e.target.value)}
                  placeholder="e.g. Dispatched via FEFO batch allocation"
                  className="w-full px-3.5 py-2.5 text-xs bg-background border border-input rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
              </div>
            </div>
          )}
        </div>

        {/* Linked Distributions (only shown after issuance exists) */}
        {review.distributions && review.distributions.length > 0 && (
          <div className="rounded-2xl border border-border bg-muted/10 overflow-hidden">
            <div className="px-4 py-2.5 bg-muted/30 border-b border-border flex items-center gap-2">
              <Truck className="w-4 h-4 text-primary" />
              <span className="text-xs font-bold text-foreground">
                Issued Distributions ({review.distributions.length})
              </span>
            </div>
            <div className="divide-y divide-border/60">
              {review.distributions.map((d: any) => (
                <div key={d.DistributionID} className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-primary">{d.DistributionNumber}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          d.Status === 'Received'
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            : 'bg-primary/15 text-primary'
                        }`}
                      >
                        {d.Status}
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
                      {d.TotalQuantity} units
                      {d.ReceivedDate ? ` • Received ${d.TotalReceivedQuantity}u` : ' • Awaiting Pharmacy receipt'}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Collapsible Audit Trail */}
        {review.auditLogs && review.auditLogs.length > 0 && (
          <div className="rounded-2xl border border-border overflow-hidden">
            <button
              type="button"
              onClick={() => setShowAuditLog((v) => !v)}
              className="w-full px-4 py-2.5 bg-muted/20 hover:bg-muted/30 transition-colors flex items-center justify-between text-xs font-bold text-foreground"
            >
              <span className="flex items-center gap-2">
                <History className="w-4 h-4 text-primary" />
                Activity &amp; Audit History ({review.auditLogs.length})
              </span>
              {showAuditLog ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
            </button>

            {showAuditLog && (
              <div className="divide-y divide-border/60 max-h-52 overflow-y-auto bg-card">
                {review.auditLogs.map((log: any) => (
                  <div key={log.AuditID} className="px-4 py-2.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                    <div>
                      <span className="font-mono font-bold text-foreground">{log.Action}</span>
                      {log.NewStatus && (
                        <span className="text-[10px] text-muted-foreground ml-1.5">
                          ({log.PreviousStatus ? `${log.PreviousStatus} → ${log.NewStatus}` : log.NewStatus})
                        </span>
                      )}
                      {log.Notes && <p className="text-[11px] text-muted-foreground mt-0.5">{log.Notes}</p>}
                    </div>
                    <div className="text-left sm:text-right text-[10px] text-muted-foreground shrink-0">
                      <span className="font-semibold text-foreground">{log.ActorName || `User #${log.ActorUserID}`}</span>
                      {' • '}
                      {new Date(log.CreatedDate).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Sticky Footer Action Bar */}
      <div className="p-4 sm:px-6 sm:py-4 border-t border-border bg-muted/30 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5 shrink-0">
        {(s.canApprove || s.allOutOfStock) && !s.canRelease && !isFulfilled && !isRejectedOrCancelled ? (
          isRejectMode ? (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setIsRejectMode(false);
                  setRejectionReason('');
                }}
                disabled={isSubmitting}
                className="w-full sm:w-auto"
              >
                Back
              </Button>
              <Button
                type="button"
                variant="destructive"
                onClick={handleRejectRequest}
                disabled={isSubmitting || !rejectionReason.trim()}
                className="w-full sm:w-auto font-bold"
              >
                <XCircle className="w-4 h-4 mr-1.5" />
                {isSubmitting ? 'Rejecting...' : 'Confirm Rejection'}
              </Button>
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                {s.canReject && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setIsRejectMode(true)}
                    disabled={isSubmitting}
                    className="flex-1 sm:flex-none text-destructive border-destructive/30 hover:bg-destructive/10"
                  >
                    <XCircle className="w-4 h-4 mr-1.5" />
                    Reject
                  </Button>
                )}
                {ns === 'SUBMITTED' && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleMarkUnderReview}
                    disabled={isSubmitting}
                    className="flex-1 sm:flex-none"
                  >
                    <Clock className="w-4 h-4 mr-1.5" />
                    Reviewing
                  </Button>
                )}
                {s.canCancel && (
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={handleCancelRequest}
                    disabled={isSubmitting}
                    className="text-muted-foreground hover:text-destructive px-2.5"
                  >
                    <Ban className="w-4 h-4 mr-1" />
                    <span>Cancel</span>
                  </Button>
                )}
              </div>

              {s.allOutOfStock ? (
                <Button
                  type="button"
                  onClick={handleMarkAwaitingReplenishment}
                  disabled={isSubmitting}
                  className="w-full sm:w-auto bg-orange-600 hover:bg-orange-700 text-white font-bold shadow-lg shadow-orange-600/20"
                >
                  <AlertTriangle className="w-4 h-4 mr-1.5" />
                  {isSubmitting
                    ? 'Saving...'
                    : isAwaitingReplenishment
                      ? 'Update Replenishment Note'
                      : 'Mark Awaiting Replenishment'}
                </Button>
              ) : (
                <Button
                  type="button"
                  onClick={() => setShowConfirmApproval(true)}
                  disabled={isSubmitting || totalProposedApproval <= 0}
                  className="w-full sm:w-auto bg-primary hover:bg-primary/90 text-primary-foreground font-bold shadow-lg shadow-primary/20"
                >
                  <CheckCircle2 className="w-4 h-4 mr-1.5" />
                  {s.canPartialApprove || totalProposedApproval < summaryTotalRemainingToApprove
                    ? `Approve Available (${totalProposedApproval} u)`
                    : `Review & Approve (${totalProposedApproval} u)`}
                </Button>
              )}
            </>
          )
        ) : isApprovedStage && !isFulfilled && !isRejectedOrCancelled ? (
          <>
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              {onClose && (
                <Button type="button" variant="outline" onClick={onClose} className="flex-1 sm:flex-none">
                  Close
                </Button>
              )}
              {s.canApprove && totalProposedApproval > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowConfirmApproval(true)}
                  disabled={isSubmitting}
                  className="flex-1 sm:flex-none border-emerald-500/40 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10 font-bold"
                >
                  <CheckCircle2 className="w-4 h-4 mr-1.5" />
                  Approve Replenished (+{totalProposedApproval} u)
                </Button>
              )}
              {s.canCancel && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={handleCancelRequest}
                  disabled={isSubmitting}
                  className="text-muted-foreground hover:text-destructive px-2.5"
                >
                  <Ban className="w-4 h-4 sm:mr-1" />
                  <span className="hidden sm:inline">Cancel</span>
                </Button>
              )}
            </div>

            {s.canRelease && (
              <Button
                type="button"
                onClick={handleControlledRelease}
                disabled={isSubmitting || totalProposedInput <= 0}
                className="w-full sm:w-auto bg-primary hover:bg-primary/90 text-primary-foreground font-bold shadow-lg shadow-primary/20"
              >
                <Send className="w-4 h-4 mr-1.5" />
                {s.totalShortage > 0 || totalProposedInput < (s.totalRemaining ?? 0)
                  ? `Issue Partial Release (${totalProposedInput} u)`
                  : `Release Stock (${totalProposedInput} u)`}
              </Button>
            )}
          </>
        ) : (
          <div className="w-full flex justify-end">
            {onClose && (
              <Button type="button" variant="outline" onClick={onClose} className="w-full sm:w-auto">
                Close
              </Button>
            )}
          </div>
        )}
      </div>
      <RequisitionIssueSlipModal
        isOpen={printRisOpen}
        onClose={() => setPrintRisOpen(false)}
        data={{
          risNumber: review.RequestNumber,
          office: facilityDisplay,
          requestDate: review.RequestDate,
          priority: review.Priority,
          purpose: review.Purpose || '',
          requestedByName: requesterDisplay,
          requestedByDesignation: facilityDisplay,
          requestedDate: review.RequestDate,
          approvedByName: review.ReviewedByName || review.ApprovedByName || '',
          approvedByDesignation: review.ReviewedByName || review.ApprovedByName ? 'Warehouse Administrator' : '',
          approvedDate: review.ApprovedDate || review.ReviewedDate || '',
          issuedByName: review.ReleasedByName || '',
          issuedByDesignation: review.ReleasedByName ? 'Central Warehouse' : '',
          issuedDate: review.LastReleasedDate || '',
          items: (review.items || []).map((item: any) => {
            const qtyIssued =
              Number(item.QuantityReleased || 0) > 0
                ? item.QuantityReleased
                : Number(item.QuantityApproved || 0) > 0
                  ? item.QuantityApproved
                  : '';
            const avail = Number(item.AvailableStock ?? 0);
            const hasStock = avail > 0 || Number(item.QuantityApproved || 0) > 0 || Number(item.QuantityReleased || 0) > 0;
            return {
              date: review.RequestDate,
              unitName: item.UnitName || '',
              description: item.ProductName,
              quantityRequested: item.QuantityRequested,
              stockAvailable: hasStock,
              quantityIssued: qtyIssued,
              remarks: review.AdminRemarks || review.ShortageNotes || '',
            };
          }),
        }}
      />
    </div>
  );
}
