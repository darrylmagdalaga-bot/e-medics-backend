import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Tags,
  Plus,
  Search,
  CheckCircle2,
  Clock,
  AlertTriangle,
  History,
  XCircle,
  Send,
  ShieldCheck,
  RefreshCw,
  FileText,
  X,
  ArrowRightLeft,
  Calendar,
  Building2,
  Edit3,
  BarChart3,
  Package,
} from 'lucide-react';
import { toast } from 'sonner';
import { API_URL, getActiveUserId } from '../../../../app/api-config';
import { Button } from '../../../../components/ui/button';
import { SearchableSelect } from '../../../../components/forms/SearchableSelect';
import { SelectBox } from '../../../../components/forms/SelectBox';
import { DatePickerField } from '../../../../components/forms/DatePickerField';
import { Modal } from '../../../../components/feedback/Modal';

type ViewTab = 'prices' | 'missing' | 'reports';
type ReportSubTab = 'revisions' | 'overrides' | 'batches';

function getAuthHeaders(): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    'x-user-id': getActiveUserId(),
    'Bypass-Tunnel-Reminder': 'true',
  };
}

function isUserAdmin(): boolean {
  if (typeof window === 'undefined') return false;
  const role = (sessionStorage.getItem('pharma_role') || localStorage.getItem('pharma_role') || '').toLowerCase();
  return role === 'admin' || role.includes('administrator');
}

function StatusBadge({ status }: { status: string }) {
  const s = String(status || 'Draft');
  const cls =
    s === 'Active'
      ? 'bg-[#00C99A]/15 text-[#009973] dark:text-[#00C99A] border-[#00C99A]/30'
      : s === 'Pending Approval'
        ? 'bg-[#F5A623]/15 text-amber-700 dark:text-[#F5A623] border-[#F5A623]/30'
        : s === 'Draft'
          ? 'bg-[#0878FF]/15 text-[#0878FF] dark:text-[#16B8FF] border-[#0878FF]/30'
          : s === 'Rejected'
            ? 'bg-[#F04452]/15 text-[#F04452] border-[#F04452]/30'
            : 'bg-muted text-muted-foreground border-border';

  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${cls}`}>
      {s}
    </span>
  );
}

export function ProcurementPrices() {
  const queryClient = useQueryClient();
  const isAdmin = isUserAdmin();

  const [activeTab, setActiveTab] = useState<ViewTab>('prices');
  const [reportTab, setReportTab] = useState<ReportSubTab>('revisions');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [supplierFilter, setSupplierFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');

  // Form Modal State
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [medicineId, setMedicineId] = useState('');
  const [unitId, setUnitId] = useState('');
  const [unitConversionFactor, setUnitConversionFactor] = useState('1');
  const [unitCost, setUnitCost] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [procurementReference, setProcurementReference] = useState('');
  const [effectiveFrom, setEffectiveFrom] = useState(() => new Date().toISOString().slice(0, 10));
  const [effectiveTo, setEffectiveTo] = useState('');
  const [remarks, setRemarks] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // Reject Modal State
  const [rejectTarget, setRejectTarget] = useState<any | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');

  // History Drawer State
  const [historyMedicineId, setHistoryMedicineId] = useState<number | null>(null);

  // Fetch Dashboard + Prices
  const { data: dashboard, isLoading, refetch } = useQuery({
    queryKey: ['warehouse-procurement-prices', statusFilter, supplierFilter, categoryFilter, search],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      if (supplierFilter) params.set('supplierId', supplierFilter);
      if (categoryFilter) params.set('categoryId', categoryFilter);
      if (search.trim()) params.set('search', search.trim());
      const res = await fetch(`${API_URL}/api/warehouse/procurement-prices?${params.toString()}`, {
        headers: getAuthHeaders(),
      });
      if (!res.ok) throw new Error('Failed to load procurement prices');
      return res.json();
    },
  });

  // Fetch Reports when Reports tab is active
  const { data: reportsData, isLoading: loadingReports } = useQuery({
    queryKey: ['warehouse-procurement-reports', supplierFilter, search],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (supplierFilter) params.set('supplierId', supplierFilter);
      const res = await fetch(`${API_URL}/api/warehouse/procurement-prices/reports?${params.toString()}`, {
        headers: getAuthHeaders(),
      });
      if (!res.ok) throw new Error('Failed to load procurement reports');
      return res.json();
    },
    enabled: activeTab === 'reports',
  });

  // Fetch History when inspecting a medicine
  const { data: historyData, isLoading: loadingHistory } = useQuery({
    queryKey: ['warehouse-procurement-history', historyMedicineId],
    queryFn: async () => {
      const res = await fetch(`${API_URL}/api/warehouse/procurement-prices/${historyMedicineId}/history`, {
        headers: getAuthHeaders(),
      });
      if (!res.ok) throw new Error('Failed to load price history');
      return res.json();
    },
    enabled: Boolean(historyMedicineId),
  });

  // Master Lookups (active medicines only for new procurement price creation)
  const { data: medicines = [] } = useQuery({
    queryKey: ['warehouse-medicines-active'],
    queryFn: () => fetch(`${API_URL}/api/warehouse/medicines?activeOnly=true`, { headers: getAuthHeaders() }).then(r => r.json()),
  });

  const { data: units = [] } = useQuery({
    queryKey: ['warehouse-units'],
    queryFn: () => fetch(`${API_URL}/api/warehouse/medicine-units`, { headers: getAuthHeaders() }).then(r => r.json()),
  });

  const { data: suppliers = [] } = useQuery({
    queryKey: ['warehouse-suppliers'],
    queryFn: () => fetch(`${API_URL}/api/warehouse/suppliers`, { headers: getAuthHeaders() }).then(r => r.json()),
  });

  const { data: categories = [] } = useQuery({
    queryKey: ['warehouse-categories'],
    queryFn: () => fetch(`${API_URL}/api/warehouse/medicine-categories`, { headers: getAuthHeaders() }).then(r => r.json()),
  });

  const medicineOptions = useMemo(() => (
    (Array.isArray(medicines) ? medicines : []).map((m: any) => ({
      value: String(m.id),
      label: m.productName,
      subtitle: m.genericName && m.genericName !== m.productName ? m.genericName : (m.categoryName || undefined),
      badge: m.unitName || undefined,
    }))
  ), [medicines]);

  const supplierOptions = useMemo(() => (
    (Array.isArray(suppliers) ? suppliers : []).map((s: any) => ({
      value: String(s.id),
      label: s.supplierName,
      subtitle: s.supplierCode || s.supplierType || undefined,
      badge: s.status || 'Active',
    }))
  ), [suppliers]);

  const selectedMedObj = useMemo(
    () => (Array.isArray(medicines) ? medicines : []).find((m: any) => String(m.id) === String(medicineId)),
    [medicines, medicineId]
  );

  const normalizedPreview = useMemo(() => {
    const c = Number(unitCost);
    const f = Number(unitConversionFactor) || 1;
    if (!c || c <= 0 || f <= 0) return null;
    return (c / f).toFixed(4);
  }, [unitCost, unitConversionFactor]);

  const refreshAll = () => {
    queryClient.invalidateQueries({ queryKey: ['warehouse-procurement-prices'] });
    queryClient.invalidateQueries({ queryKey: ['warehouse-procurement-reports'] });
    queryClient.invalidateQueries({ queryKey: ['warehouse-procurement-history'] });
    queryClient.invalidateQueries({ queryKey: ['warehouse-medicines'] });
    refetch();
  };

  const openCreateModal = (prefillMed?: any) => {
    setEditingId(null);
    const medIdStr = prefillMed ? String(prefillMed.MedicineID || prefillMed.id) : '';
    const baseUnitStr = prefillMed ? String(prefillMed.BaseUnitID || prefillMed.unitId || '') : '';
    setMedicineId(medIdStr);
    setUnitId(baseUnitStr);
    setUnitConversionFactor('1');
    setUnitCost('');
    setSupplierId('');
    setProcurementReference('');
    setEffectiveFrom(new Date().toISOString().slice(0, 10));
    setEffectiveTo('');
    setRemarks('');
    setAttachmentName('');
    setIsFormOpen(true);
  };

  const openEditModal = (row: any) => {
    setEditingId(row.ProcurementPriceID);
    setMedicineId(String(row.MedicineID));
    setUnitId(String(row.UnitID || row.BaseUnitID || ''));
    setUnitConversionFactor(String(row.UnitConversionFactor || 1));
    setUnitCost(String(row.UnitCost));
    setSupplierId(row.SupplierID ? String(row.SupplierID) : '');
    setProcurementReference(row.ProcurementReference || '');
    setEffectiveFrom(row.EffectiveFrom || new Date().toISOString().slice(0, 10));
    setEffectiveTo(row.EffectiveTo || '');
    setRemarks(row.Remarks || '');
    setAttachmentName(row.AttachmentName || '');
    setIsFormOpen(true);
  };

  const handleSave = async (submitForApproval: boolean) => {
    if (!medicineId) {
      toast.error('Please select a medicine.');
      return;
    }
    if (!unitCost || Number(unitCost) <= 0) {
      toast.error('Please enter a valid positive Unit Cost.');
      return;
    }
    if (!effectiveFrom) {
      toast.error('Effective From date is required.');
      return;
    }
    if (effectiveTo && effectiveTo < effectiveFrom) {
      toast.error('Effective To date cannot be earlier than Effective From.');
      return;
    }

    setIsSaving(true);
    try {
      const payload = {
        medicineId: Number(medicineId),
        unitId: unitId ? Number(unitId) : Number(selectedMedObj?.unitId || 1),
        unitConversionFactor: Number(unitConversionFactor) || 1,
        unitCost: Number(unitCost),
        supplierId: supplierId ? Number(supplierId) : null,
        procurementReference: procurementReference.trim() || null,
        effectiveFrom,
        effectiveTo: effectiveTo || null,
        remarks: remarks.trim() || null,
        attachmentName: attachmentName.trim() || null,
        submitForApproval,
      };

      const url = editingId
        ? `${API_URL}/api/warehouse/procurement-prices/${editingId}`
        : `${API_URL}/api/warehouse/procurement-prices`;
      const method = editingId ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: getAuthHeaders(),
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to save procurement price');

      if (editingId && submitForApproval) {
        const subRes = await fetch(`${API_URL}/api/warehouse/procurement-prices/${editingId}/submit`, {
          method: 'POST',
          headers: getAuthHeaders(),
        });
        if (!subRes.ok) {
          const sj = await subRes.json();
          throw new Error(sj.error || 'Saved changes, but failed to submit for approval');
        }
      }

      toast.success(
        submitForApproval
          ? 'Procurement price submitted for Administrator approval.'
          : editingId
            ? 'Procurement price updated.'
            : 'Procurement price saved as Draft.'
      );
      setIsFormOpen(false);
      refreshAll();
    } catch (err: any) {
      toast.error(err.message || 'Operation failed');
    } finally {
      setIsSaving(false);
    }
  };

  const handleWorkflowAction = async (id: number, action: 'submit' | 'approve') => {
    try {
      const res = await fetch(`${API_URL}/api/warehouse/procurement-prices/${id}/${action}`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({}),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || `Failed to ${action} price`);
      toast.success(action === 'approve' ? 'Procurement price approved and activated!' : 'Submitted for Administrator approval.');
      refreshAll();
    } catch (err: any) {
      toast.error(err.message || 'Action failed');
    }
  };

  const handleConfirmReject = async () => {
    if (!rejectTarget) return;
    if (!rejectionReason.trim()) {
      toast.error('Rejection reason is mandatory.');
      return;
    }
    try {
      const res = await fetch(`${API_URL}/api/warehouse/procurement-prices/${rejectTarget.ProcurementPriceID}/reject`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ rejectionReason: rejectionReason.trim() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Rejection failed');
      toast.success('Procurement price rejected.');
      setRejectTarget(null);
      setRejectionReason('');
      refreshAll();
    } catch (err: any) {
      toast.error(err.message || 'Rejection failed');
    }
  };

  const summary = dashboard?.summary || {};
  const prices = dashboard?.prices || [];
  const missingList = (dashboard?.medicinesWithoutApprovedPrices || []).filter((m: any) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      String(m.ProductName || '').toLowerCase().includes(q) ||
      String(m.GenericName || '').toLowerCase().includes(q) ||
      String(m.CategoryName || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-card border border-border rounded-2xl p-4 sm:p-5 shadow-xs">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#0878FF]/15 text-[#0878FF] dark:text-[#16B8FF] flex items-center justify-center shrink-0">
            <Tags className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-foreground tracking-tight">
              Medicine Procurement Price Management
            </h2>
            <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
              Centralized approved bidding &amp; contract pricing with historical audit trail and automatic Delivery Receipt retrieval.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            onClick={refreshAll}
            className="h-10 rounded-xl font-semibold"
          >
            <RefreshCw className={`w-4 h-4 mr-1.5 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button
            type="button"
            onClick={() => openCreateModal()}
            className="h-10 rounded-xl font-bold warehouse-btn-primary"
          >
            <Plus className="w-4 h-4 mr-1.5" />
            New Procurement Price
          </Button>
        </div>
      </div>

      {/* KPI Dashboard Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <button
          type="button"
          onClick={() => { setActiveTab('prices'); setStatusFilter('Active'); }}
          className="text-left p-3.5 rounded-2xl border border-border bg-card hover:border-[#0878FF]/50 transition-all shadow-xs cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground">
            <span>Active Priced</span>
            <CheckCircle2 className="w-4 h-4 text-[#00C99A]" />
          </div>
          <p className="text-2xl font-black text-foreground mt-1.5">
            {summary.totalMedicinesWithActivePrices ?? 0}
          </p>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            of {summary.totalCatalogMedicines ?? 0} medicines
          </p>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('missing')}
          className="text-left p-3.5 rounded-2xl border border-border bg-card hover:border-[#F5A623]/50 transition-all shadow-xs cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground">
            <span>Missing Price</span>
            <AlertTriangle className="w-4 h-4 text-[#F5A623]" />
          </div>
          <p className="text-2xl font-black text-amber-600 dark:text-[#F5A623] mt-1.5">
            {summary.medicinesWithoutApprovedPrices ?? 0}
          </p>
          <p className="text-[11px] text-muted-foreground mt-0.5">Needs bid setup</p>
        </button>

        <button
          type="button"
          onClick={() => { setActiveTab('prices'); setStatusFilter('Pending Approval'); }}
          className="text-left p-3.5 rounded-2xl border border-border bg-card hover:border-[#0878FF]/50 transition-all shadow-xs cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground">
            <span>Pending Approval</span>
            <Clock className="w-4 h-4 text-[#0878FF] dark:text-[#16B8FF]" />
          </div>
          <p className="text-2xl font-black text-[#0878FF] dark:text-[#16B8FF] mt-1.5">
            {summary.pendingPriceApprovals ?? 0}
          </p>
          <p className="text-[11px] text-muted-foreground mt-0.5">Awaiting admin</p>
        </button>

        <div className="p-3.5 rounded-2xl border border-border bg-card shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground">
            <span>Updated (30d)</span>
            <History className="w-4 h-4 text-primary" />
          </div>
          <p className="text-2xl font-black text-foreground mt-1.5">
            {summary.recentlyUpdatedPrices ?? 0}
          </p>
          <p className="text-[11px] text-muted-foreground mt-0.5">Recent revisions</p>
        </div>

        <button
          type="button"
          onClick={() => { setActiveTab('prices'); setStatusFilter('Expired'); }}
          className="text-left p-3.5 rounded-2xl border border-border bg-card hover:border-[#F04452]/50 transition-all shadow-xs cursor-pointer col-span-2 sm:col-span-1"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground">
            <span>Expiring (30d)</span>
            <Calendar className="w-4 h-4 text-[#F04452]" />
          </div>
          <p className="text-2xl font-black text-[#F04452] mt-1.5">
            {summary.expiringProcurementPrices ?? 0}
          </p>
          <p className="text-[11px] text-muted-foreground mt-0.5">Contract ending</p>
        </button>
      </div>

      {/* Navigation Tabs & Filters */}
      <div className="bg-card border border-border rounded-2xl p-3.5 sm:p-4 space-y-3 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
          <div className="flex items-center gap-1.5 p-1 rounded-xl bg-secondary/70 dark:bg-[#0D1B30] border border-border">
            <button
              type="button"
              onClick={() => setActiveTab('prices')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'prices'
                  ? 'bg-[#0878FF] text-white shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Price Registry ({prices.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('missing')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'missing'
                  ? 'bg-[#F5A623] text-white shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Without Approved Price ({summary.medicinesWithoutApprovedPrices ?? 0})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('reports')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'reports'
                  ? 'bg-[#0878FF] text-white shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              Price &amp; Valuation Reports
            </button>
          </div>
        </div>

        {/* Search & Filter Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search medicine, generic name, bidding ref, supplier..."
              className="w-full h-10 pl-9 pr-8 rounded-xl border border-input bg-background text-xs sm:text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {activeTab === 'prices' && (
            <div className="flex flex-wrap items-center gap-2">
              <SelectBox
                value={statusFilter}
                onValueChange={setStatusFilter}
                searchable={false}
                containerClassName="w-44"
                triggerClassName="rounded-xl text-xs sm:text-sm font-medium"
                options={[
                  { value: 'ALL', label: 'All Price Statuses' },
                  { value: 'Active', label: 'Active' },
                  { value: 'Pending Approval', label: 'Pending Approval' },
                  { value: 'Draft', label: 'Draft' },
                  { value: 'Superseded', label: 'Superseded' },
                  { value: 'Expired', label: 'Expired' },
                  { value: 'Rejected', label: 'Rejected' },
                ]}
              />

              <SelectBox
                value={supplierFilter}
                onValueChange={setSupplierFilter}
                containerClassName="w-48"
                triggerClassName="rounded-xl text-xs sm:text-sm font-medium"
                options={[
                  { value: '', label: 'All Suppliers' },
                  ...(Array.isArray(suppliers)
                    ? suppliers.map((s: any) => ({
                        value: String(s.id),
                        label: s.supplierName || s.name || 'Unnamed Supplier',
                      }))
                    : []),
                ]}
              />
            </div>
          )}
        </div>
      </div>

      {/* TAB 1: Price Registry */}
      {activeTab === 'prices' && (
        <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-xs">
          {prices.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <Tags className="w-10 h-10 text-muted-foreground/40 mx-auto" />
              <h3 className="text-sm font-bold text-foreground">No procurement price records found</h3>
              <p className="text-xs text-muted-foreground max-w-md mx-auto">
                Add approved bidding or contract prices here so Warehouse receiving automatically populates unit costs without repetitive manual encoding.
              </p>
              <Button type="button" onClick={() => openCreateModal()} className="rounded-xl warehouse-btn-primary">
                <Plus className="w-4 h-4 mr-1.5" /> Create First Procurement Price
              </Button>
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden lg:block overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-muted/50 border-b border-border text-xs font-bold uppercase text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3">Medicine</th>
                      <th className="px-4 py-3">Unit &amp; Conv.</th>
                      <th className="px-4 py-3 text-right">Approved Cost</th>
                      <th className="px-4 py-3">Supplier / Bid Ref</th>
                      <th className="px-4 py-3">Effective Period</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {prices.map((row: any) => (
                      <tr key={row.ProcurementPriceID} className="hover:bg-muted/30 transition-colors">
                        <td className="px-4 py-3">
                          <div className="font-bold text-foreground flex items-center gap-1.5 flex-wrap">
                            <span>{row.ProductName}</span>
                            {(row.MedicineIsActive === false || row.MedicineIsActive === 0 || (row.MedicineStatus && String(row.MedicineStatus).toLowerCase() !== 'active')) && (
                              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-zinc-200 dark:bg-zinc-700 text-zinc-700 dark:text-zinc-200">
                                Inactive
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {row.GenericName} {row.CategoryName ? `• ${row.CategoryName}` : ''}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <span className="font-semibold text-foreground">{row.PurchasingUnitName || row.BaseUnitName}</span>
                          {Number(row.UnitConversionFactor) > 1 && (
                            <span className="block text-[11px] text-muted-foreground">
                              1 = {row.UnitConversionFactor} {row.BaseUnitName} (₱{Number(row.NormalizedBaseUnitCost).toFixed(2)}/{row.BaseUnitName})
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-extrabold text-foreground">
                          ₱{Number(row.UnitCost).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <div className="font-semibold text-foreground">{row.SupplierName || 'All Suppliers (Standard)'}</div>
                          <div className="text-muted-foreground font-mono">{row.ProcurementReference || '—'}</div>
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground font-mono">
                          <div>From: <strong className="text-foreground">{row.EffectiveFrom}</strong></div>
                          <div>To: {row.EffectiveTo || 'Open-ended'}</div>
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={row.Status} />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setHistoryMedicineId(row.MedicineID)}
                              className="p-1.5 rounded-lg border border-border hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                              title="View Price History & Audit Trail"
                            >
                              <History className="w-3.5 h-3.5" />
                            </button>

                            {['Draft', 'Rejected', 'Pending Approval'].includes(row.StoredStatus) && (
                              <button
                                type="button"
                                onClick={() => openEditModal(row)}
                                className="p-1.5 rounded-lg border border-border hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                                title="Edit"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {['Draft', 'Rejected'].includes(row.StoredStatus) && (
                              <button
                                type="button"
                                onClick={() => handleWorkflowAction(row.ProcurementPriceID, 'submit')}
                                className="px-2.5 py-1 rounded-lg bg-[#0878FF]/15 text-[#0878FF] dark:text-[#16B8FF] text-xs font-bold hover:bg-[#0878FF]/25 transition-colors"
                              >
                                Submit
                              </button>
                            )}

                            {isAdmin && ['Draft', 'Pending Approval'].includes(row.StoredStatus) && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleWorkflowAction(row.ProcurementPriceID, 'approve')}
                                  className="px-2.5 py-1 rounded-lg bg-[#00C99A]/15 text-[#009973] dark:text-[#00C99A] text-xs font-bold hover:bg-[#00C99A]/25 transition-colors"
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  onClick={() => { setRejectTarget(row); setRejectionReason(''); }}
                                  className="px-2.5 py-1 rounded-lg bg-[#F04452]/15 text-[#F04452] text-xs font-bold hover:bg-[#F04452]/25 transition-colors"
                                >
                                  Reject
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Cards */}
              <div className="lg:hidden divide-y divide-border/60">
                {prices.map((row: any) => (
                  <div key={row.ProcurementPriceID} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h4 className="font-bold text-sm text-foreground truncate flex items-center gap-1.5">
                          <span className="truncate">{row.ProductName}</span>
                          {(row.MedicineIsActive === false || row.MedicineIsActive === 0 || (row.MedicineStatus && String(row.MedicineStatus).toLowerCase() !== 'active')) && (
                            <span className="shrink-0 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-zinc-200 dark:bg-zinc-700 text-zinc-700 dark:text-zinc-200">
                              Inactive
                            </span>
                          )}
                        </h4>
                        <p className="text-xs text-muted-foreground truncate">
                          {row.SupplierName || 'Standard Contract'} • {row.ProcurementReference || 'No Ref'}
                        </p>
                      </div>
                      <StatusBadge status={row.Status} />
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-xs bg-muted/30 p-2.5 rounded-xl border border-border/50">
                      <div>
                        <span className="text-[10px] uppercase text-muted-foreground block">Unit Cost</span>
                        <span className="font-mono font-extrabold text-primary">
                          ₱{Number(row.UnitCost).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase text-muted-foreground block">Unit</span>
                        <span className="font-semibold text-foreground">{row.PurchasingUnitName || row.BaseUnitName}</span>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] uppercase text-muted-foreground block">Effective</span>
                        <span className="font-mono text-foreground">{row.EffectiveFrom}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setHistoryMedicineId(row.MedicineID)}
                        className="px-3 py-1.5 rounded-xl border border-border text-xs font-semibold text-foreground"
                      >
                        History
                      </button>
                      {['Draft', 'Rejected'].includes(row.StoredStatus) && (
                        <button
                          type="button"
                          onClick={() => handleWorkflowAction(row.ProcurementPriceID, 'submit')}
                          className="px-3 py-1.5 rounded-xl bg-[#0878FF]/15 text-[#0878FF] dark:text-[#16B8FF] text-xs font-bold"
                        >
                          Submit
                        </button>
                      )}
                      {isAdmin && ['Draft', 'Pending Approval'].includes(row.StoredStatus) && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleWorkflowAction(row.ProcurementPriceID, 'approve')}
                            className="px-3 py-1.5 rounded-xl bg-[#00C99A] text-white text-xs font-bold"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => { setRejectTarget(row); setRejectionReason(''); }}
                            className="px-3 py-1.5 rounded-xl bg-[#F04452]/15 text-[#F04452] text-xs font-bold"
                          >
                            Reject
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 2: Medicines Without Approved Prices */}
      {activeTab === 'missing' && (
        <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-xs">
          <div className="p-4 border-b border-border bg-amber-500/5 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-amber-700 dark:text-[#F5A623]">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{missingList.length} catalog medicine(s) do not have an active approved procurement price yet.</span>
            </div>
          </div>

          <div className="divide-y divide-border/60">
            {missingList.map((m: any) => (
              <div key={m.MedicineID} className="p-3.5 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-muted/20">
                <div className="min-w-0">
                  <div className="font-bold text-sm text-foreground truncate">{m.ProductName}</div>
                  <div className="text-xs text-muted-foreground">
                    {m.GenericName} • {m.CategoryName || 'Uncategorized'} • Base Unit: <strong>{m.BaseUnitName}</strong>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setHistoryMedicineId(m.MedicineID)}
                    className="px-3 py-1.5 rounded-xl border border-border text-xs font-semibold text-muted-foreground hover:text-foreground"
                  >
                    History
                  </button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => openCreateModal(m)}
                    className="rounded-xl warehouse-btn-primary text-xs font-bold"
                  >
                    <Plus className="w-3.5 h-3.5 mr-1" /> Set Price
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: Procurement Price & Valuation Reports (Phase 5) */}
      {activeTab === 'reports' && (
        <div className="bg-card border border-border rounded-2xl p-4 space-y-4 shadow-xs">
          <div className="flex flex-wrap items-center gap-2 border-b border-border pb-3">
            <button
              type="button"
              onClick={() => setReportTab('revisions')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                reportTab === 'revisions'
                  ? 'bg-[#0878FF]/15 text-[#0878FF] dark:text-[#16B8FF] border-[#0878FF]/40'
                  : 'bg-background text-muted-foreground border-border'
              }`}
            >
              Price Revision History
            </button>
            <button
              type="button"
              onClick={() => setReportTab('overrides')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                reportTab === 'overrides'
                  ? 'bg-[#F5A623]/15 text-amber-700 dark:text-[#F5A623] border-[#F5A623]/40'
                  : 'bg-background text-muted-foreground border-border'
              }`}
            >
              DR Overrides &amp; Variance ({reportsData?.overrides?.length || 0})
            </button>
            <button
              type="button"
              onClick={() => setReportTab('batches')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                reportTab === 'batches'
                  ? 'bg-[#00C99A]/15 text-[#009973] dark:text-[#00C99A] border-[#00C99A]/40'
                  : 'bg-background text-muted-foreground border-border'
              }`}
            >
              Batch Acquisition Cost Valuation ({reportsData?.batchAcquisitions?.length || 0})
            </button>
          </div>

          {loadingReports ? (
            <div className="p-8 text-center text-xs text-muted-foreground">Loading procurement reports...</div>
          ) : reportTab === 'revisions' ? (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-muted/50 border-b border-border uppercase text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2.5">Medicine</th>
                    <th className="px-3 py-2.5">Ref / Supplier</th>
                    <th className="px-3 py-2.5 text-right">Unit Cost</th>
                    <th className="px-3 py-2.5">Effective</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5">Approved By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {(reportsData?.revisions || []).map((r: any) => (
                    <tr key={r.ProcurementPriceID}>
                      <td className="px-3 py-2.5 font-bold text-foreground">{r.ProductName}</td>
                      <td className="px-3 py-2.5">{r.ProcurementReference || '—'} • {r.SupplierName || 'Standard'}</td>
                      <td className="px-3 py-2.5 text-right font-mono font-bold">₱{Number(r.UnitCost).toFixed(2)}</td>
                      <td className="px-3 py-2.5 font-mono">{String(r.EffectiveFrom).slice(0, 10)}</td>
                      <td className="px-3 py-2.5"><StatusBadge status={r.Status} /></td>
                      <td className="px-3 py-2.5">{r.ApprovedByName || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : reportTab === 'overrides' ? (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-muted/50 border-b border-border uppercase text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2.5">DR #</th>
                    <th className="px-3 py-2.5">Medicine</th>
                    <th className="px-3 py-2.5 text-right">Approved</th>
                    <th className="px-3 py-2.5 text-right">Applied</th>
                    <th className="px-3 py-2.5 text-right">Variance</th>
                    <th className="px-3 py-2.5">Override Reason</th>
                    <th className="px-3 py-2.5">By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {(reportsData?.overrides || []).length === 0 ? (
                    <tr><td colSpan={7} className="px-3 py-8 text-center text-muted-foreground">No Delivery Receipt price overrides recorded.</td></tr>
                  ) : (reportsData?.overrides || []).map((r: any) => (
                    <tr key={r.DeliveryReceiptItemID}>
                      <td className="px-3 py-2.5 font-mono font-bold text-primary">{r.DRNumber}</td>
                      <td className="px-3 py-2.5 font-semibold">{r.ProductName}</td>
                      <td className="px-3 py-2.5 text-right font-mono">{r.ApprovedProcurementCost != null ? `₱${Number(r.ApprovedProcurementCost).toFixed(2)}` : 'Missing'}</td>
                      <td className="px-3 py-2.5 text-right font-mono font-bold">₱{Number(r.ActualReceivingCost).toFixed(2)}</td>
                      <td className="px-3 py-2.5 text-right font-mono font-bold text-amber-600 dark:text-[#F5A623]">₱{Number(r.TotalVariance || 0).toFixed(2)}</td>
                      <td className="px-3 py-2.5">{r.PriceOverrideReason || '—'}</td>
                      <td className="px-3 py-2.5">{r.OverriddenByName || 'System'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-muted/50 border-b border-border uppercase text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2.5">Medicine / Batch</th>
                    <th className="px-3 py-2.5">Source DR</th>
                    <th className="px-3 py-2.5 text-right">Avail Qty</th>
                    <th className="px-3 py-2.5 text-right">Batch Acq. Cost</th>
                    <th className="px-3 py-2.5 text-right">Stock Value</th>
                    <th className="px-3 py-2.5">Price Source</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {(reportsData?.batchAcquisitions || []).map((b: any) => (
                    <tr key={b.InventoryID}>
                      <td className="px-3 py-2.5">
                        <span className="font-bold text-foreground block">{b.ProductName}</span>
                        <span className="text-[11px] font-mono text-muted-foreground">Batch: {b.BatchNumber || 'N/A'}</span>
                      </td>
                      <td className="px-3 py-2.5 font-mono">{b.SourceDRNumber || 'Legacy'}</td>
                      <td className="px-3 py-2.5 text-right font-mono font-bold">{b.QuantityAvailable}</td>
                      <td className="px-3 py-2.5 text-right font-mono font-bold">₱{Number(b.BatchAcquisitionCost).toFixed(2)}</td>
                      <td className="px-3 py-2.5 text-right font-mono font-extrabold text-[#009973] dark:text-[#00C99A]">₱{Number(b.RemainingBatchValue || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                      <td className="px-3 py-2.5 text-[11px] font-semibold">{b.PriceSource}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Create / Edit Procurement Price Modal */}
      <Modal
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        title={editingId ? 'Edit Procurement Price' : 'New Procurement Price'}
        description="Configure an approved contract or bidding unit cost. Approved prices auto-populate on Delivery Receipts."
        maxWidth="2xl"
        footer={
          <>
            <Button type="button" variant="outline" onClick={() => setIsFormOpen(false)} disabled={isSaving} className="rounded-xl">
              Cancel
            </Button>
            <Button type="button" variant="outline" onClick={() => handleSave(false)} disabled={isSaving} className="rounded-xl font-semibold">
              Save as Draft
            </Button>
            <Button type="button" onClick={() => handleSave(true)} disabled={isSaving} className="rounded-xl font-bold warehouse-btn-primary">
              <Send className="w-3.5 h-3.5 mr-1.5" />
              {isSaving ? 'Saving...' : 'Submit for Approval'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <SearchableSelect
            label="Medicine"
            required
            value={medicineId}
            onChange={(val) => {
              setMedicineId(val);
              const found = (Array.isArray(medicines) ? medicines : []).find((m: any) => String(m.id) === String(val));
              if (found?.unitId && !unitId) setUnitId(String(found.unitId));
            }}
            options={medicineOptions}
            placeholder="Select Medicine..."
            searchPlaceholder="Search by product or generic name..."
            disabled={Boolean(editingId)}
          />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-semibold text-foreground block mb-1.5">Purchasing Unit *</label>
              <SelectBox
                value={unitId}
                onValueChange={setUnitId}
                placeholder="Select Unit..."
                triggerClassName="rounded-xl text-sm"
                options={Array.isArray(units)
                  ? units.map((u: any) => ({
                      value: String(u.id),
                      label: u.name || u.unitName || 'Unnamed Unit',
                    }))
                  : []}
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-foreground block mb-1.5">
                Units per Purchase Qty
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={unitConversionFactor}
                onChange={(e) => setUnitConversionFactor(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-input bg-background text-sm text-foreground font-mono"
                title="Number of base catalog units inside 1 purchasing unit (default 1)"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-foreground block mb-1.5">
                Approved Unit Cost (₱) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                placeholder="0.00"
                value={unitCost}
                onChange={(e) => setUnitCost(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-input bg-background text-sm text-foreground font-mono font-bold"
              />
            </div>
          </div>

          {normalizedPreview && Number(unitConversionFactor) !== 1 && (
            <div className="p-2.5 rounded-xl bg-[#0878FF]/10 border border-[#0878FF]/25 text-xs text-[#0878FF] dark:text-[#16B8FF] flex items-center gap-2">
              <ArrowRightLeft className="w-4 h-4 shrink-0" />
              <span>
                Normalized Inventory Base Cost: <strong>₱{normalizedPreview}</strong> per <strong>{selectedMedObj?.unitName || 'base unit'}</strong>
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <SearchableSelect
              label="Supplier (Optional — leave blank for standard CHO price)"
              value={supplierId}
              onChange={setSupplierId}
              options={supplierOptions}
              placeholder="Any / Standard CHO Price"
              searchPlaceholder="Search accredited supplier..."
            />

            <div>
              <label className="text-xs font-semibold text-foreground block mb-1.5">
                Procurement / Bidding Reference
              </label>
              <input
                type="text"
                placeholder="e.g. BID-2026-Q4 / BAC-RES-042"
                value={procurementReference}
                onChange={(e) => setProcurementReference(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-input bg-background text-sm text-foreground"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <DatePickerField
              label="Effective From"
              required
              mode="general"
              value={effectiveFrom}
              onChange={setEffectiveFrom}
            />
            <DatePickerField
              label="Effective To (Optional)"
              mode="expiry"
              value={effectiveTo}
              onChange={setEffectiveTo}
              placeholder="Open-ended until revised"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-foreground block mb-1.5">Supporting Document Ref (Optional)</label>
              <input
                type="text"
                placeholder="e.g. Notice-of-Award-2026-09.pdf"
                value={attachmentName}
                onChange={(e) => setAttachmentName(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-input bg-background text-sm text-foreground"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-foreground block mb-1.5">Remarks / Notes</label>
              <input
                type="text"
                placeholder="Bidding award details or revision explanation..."
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-input bg-background text-sm text-foreground"
              />
            </div>
          </div>
        </div>
      </Modal>

      {/* Reject Reason Modal */}
      <Modal
        isOpen={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title="Reject Procurement Price"
        maxWidth="sm"
        footer={
          <>
            <Button type="button" variant="outline" onClick={() => setRejectTarget(null)}>Cancel</Button>
            <Button type="button" variant="destructive" onClick={handleConfirmReject}>Confirm Reject</Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-xs text-muted-foreground">
            Rejecting <strong className="text-foreground">{rejectTarget?.ProductName}</strong> (₱{Number(rejectTarget?.UnitCost || 0).toFixed(2)}).
          </p>
          <textarea
            rows={3}
            value={rejectionReason}
            onChange={(e) => setRejectionReason(e.target.value)}
            placeholder="Enter mandatory reason for rejection..."
            className="w-full p-3 rounded-xl border border-input bg-background text-sm text-foreground"
          />
        </div>
      </Modal>

      {/* Medicine Price History & Audit Modal */}
      <Modal
        isOpen={Boolean(historyMedicineId)}
        onClose={() => setHistoryMedicineId(null)}
        title={historyData?.medicine ? `${historyData.medicine.ProductName} — Price History` : 'Medicine Price History'}
        description="Immutable historical procurement price awards and override audit trail."
        maxWidth="3xl"
      >
        {loadingHistory ? (
          <div className="p-8 text-center text-xs text-muted-foreground">Loading historical price records...</div>
        ) : (
          <div className="space-y-5">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2">
                Historical &amp; Active Procurement Prices
              </h4>
              <div className="border border-border rounded-xl overflow-hidden">
                <table className="w-full text-xs text-left">
                  <thead className="bg-muted/50 border-b border-border text-muted-foreground uppercase">
                    <tr>
                      <th className="px-3 py-2">Effective</th>
                      <th className="px-3 py-2 text-right">Unit Cost</th>
                      <th className="px-3 py-2">Procurement Ref / Supplier</th>
                      <th className="px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {(historyData?.prices || []).length === 0 ? (
                      <tr><td colSpan={4} className="px-3 py-6 text-center text-muted-foreground">No procurement prices recorded yet.</td></tr>
                    ) : (historyData?.prices || []).map((p: any) => (
                      <tr key={p.ProcurementPriceID}>
                        <td className="px-3 py-2 font-mono">{p.EffectiveFrom}{p.EffectiveTo ? ` → ${p.EffectiveTo}` : ' → Open'}</td>
                        <td className="px-3 py-2 text-right font-mono font-bold">₱{Number(p.UnitCost).toFixed(2)} / {p.PurchasingUnitName}</td>
                        <td className="px-3 py-2">{p.ProcurementReference || '—'} {p.SupplierName ? `(${p.SupplierName})` : ''}</td>
                        <td className="px-3 py-2"><StatusBadge status={p.EffectiveStatus || p.Status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2">
                Audit Events
              </h4>
              <div className="space-y-2 max-h-56 overflow-y-auto custom-scrollbar">
                {(historyData?.auditLogs || []).length === 0 ? (
                  <p className="text-xs text-muted-foreground">No audit entries.</p>
                ) : (historyData?.auditLogs || []).map((a: any) => (
                  <div key={a.AuditID} className="p-2.5 rounded-xl border border-border/60 bg-muted/20 text-xs flex items-start justify-between gap-3">
                    <div>
                      <span className="font-bold text-foreground">{a.EventType}</span>
                      {a.NewUnitCost != null && (
                        <span className="ml-2 font-mono text-primary font-semibold">
                          {a.PreviousUnitCost != null ? `₱${Number(a.PreviousUnitCost).toFixed(2)} → ` : ''}₱{Number(a.NewUnitCost).toFixed(2)}
                        </span>
                      )}
                      {a.Reason && <p className="text-muted-foreground mt-0.5">{a.Reason}</p>}
                    </div>
                    <div className="text-right text-[11px] text-muted-foreground shrink-0">
                      <div>{a.PerformedByName || a.PerformedByUsername || 'System'}</div>
                      <div className="font-mono">{new Date(a.PerformedAt).toLocaleString()}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
