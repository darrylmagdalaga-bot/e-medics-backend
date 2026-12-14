import React, { useState, useMemo } from 'react';
import { z } from 'zod';
import {
  Pill, Activity, Archive, Fingerprint, ToggleLeft, Tag, History,
  AlertTriangle, Power, PowerOff, Eye, Edit as EditIcon, X, CheckCircle2, Clock, Loader2
} from 'lucide-react';
import { EntityPage } from '../../../../components/framework/EntityPage';
import { EntityConfig } from '../../../../components/framework/types';
import { TextInput } from '../../../../components/forms/TextInput';
import { SelectBox } from '../../../../components/forms/SelectBox';
import { Section } from '../../../../components/layout/Section';
import { Column } from '../../../../components/tables/EnterpriseTable';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { API_URL, getActiveUserId } from '../../../../app/api-config';

// 1. Zod Schema (Only Generic Name & Base Unit are required; all optional fields accept null/empty cleanly)
const optStr = (max?: number, upper = false) =>
  z.preprocess(
    (v) => (v === null || v === undefined ? '' : String(v).trim()),
    upper
      ? (max ? z.string().max(max).toUpperCase().optional() : z.string().toUpperCase().optional())
      : (max ? z.string().max(max).optional() : z.string().optional())
  );

const optNum = () =>
  z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? undefined : v),
    z.coerce.number().min(0).optional()
  );

const reqNumDefault0 = () =>
  z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? 0 : v),
    z.coerce.number().min(0).default(0)
  );

const MedicineSchema = z.object({
  id: z.string().optional(),
  medicineCode: optStr(50, true),
  genericName: z.preprocess((v) => (v === null || v === undefined ? '' : String(v)), z.string().min(1, "Generic Name is required").max(200).trim()),
  brandName: optStr(200),
  scientificName: optStr(200),
  medicineDescription: optStr(),
  
  strength: optStr(50),
  strengthUnit: optStr(50),
  dosageForm: optStr(50),
  routeOfAdministration: optStr(100),
  classification: optStr(100),
  prescriptionRequired: z.coerce.boolean().default(false),
  controlledDrug: z.coerce.boolean().default(false),
  highAlertMedication: z.coerce.boolean().default(false),
  lasa: z.coerce.boolean().default(false),
  essentialMedicine: z.coerce.boolean().default(false),
  
  categoryId: optStr(),
  unitId: z.preprocess((v) => (v === null || v === undefined ? '' : String(v)), z.string().min(1, "Base Unit is required")),
  supplierId: optStr(),
  
  manufacturer: optStr(100),
  countryOfOrigin: optStr(100),
  barcode: optStr(100),
  qrCode: optStr(),
  internalReferenceNumber: optStr(100),
  status: z.enum(['Active', 'Inactive', 'Discontinued']).default('Active'),
  
  minimumStock: reqNumDefault0(),
  maximumStock: optNum(),
  reorderLevel: reqNumDefault0(),
  reorderQuantity: optNum(),
  shelfLifeMonths: optNum(),
  fefoEnabled: z.coerce.boolean().default(true),
  allowNegativeStock: z.coerce.boolean().default(false),
  trackBatchNumbers: z.coerce.boolean().default(true),
  trackExpirationDates: z.coerce.boolean().default(true),
});

type MedicineFormData = z.infer<typeof MedicineSchema>;

const isMedicineActive = (item: any) =>
  item?.isActive !== undefined
    ? Boolean(item.isActive) && String(item?.status || 'Active').toLowerCase() === 'active'
    : String(item?.status || 'Active').toLowerCase() === 'active';

function MedicineStatusBadge({ item }: { item: any }) {
  const active = isMedicineActive(item);
  return active ? (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
      Active
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-zinc-200/80 dark:bg-zinc-700/80 text-zinc-700 dark:text-zinc-200 border border-zinc-300 dark:border-zinc-600">
      <span className="w-1.5 h-1.5 rounded-full bg-zinc-500 dark:bg-zinc-400" />
      Inactive
    </span>
  );
}

// 2. Table Columns factory (supports per-row lifecycle actions)
const createColumns = (handlers: {
  onDeactivate: (item: any) => void;
  onReactivate: (item: any) => void;
  onHistory: (item: any) => void;
}): Column<MedicineFormData>[] => [
  { id: 'medicineCode', header: 'Code', accessorKey: 'medicineCode', sortable: true },
  { id: 'genericName', header: 'Generic Name', accessorKey: 'genericName', sortable: true },
  { id: 'brandName', header: 'Brand Name', accessorKey: 'brandName', sortable: true },
  { id: 'categoryName', header: 'Category', accessorKey: 'categoryName', sortable: true },
  { id: 'unitName', header: 'Unit', accessorKey: 'unitName' },
  { id: 'supplierName', header: 'Supplier', accessorKey: 'supplierName', sortable: true },
  { id: 'strength', header: 'Strength', accessorKey: 'strength' },
  {
    id: 'activeUnitCost',
    header: 'Approved Price',
    accessorKey: 'activeUnitCost',
    cell: (item: any) => item.activeUnitCost != null
      ? <span className="font-mono font-bold text-[#009973] dark:text-[#00C99A]">₱{Number(item.activeUnitCost).toFixed(2)}</span>
      : <span className="text-xs text-muted-foreground">No Price</span>
  },
  {
    id: 'status',
    header: 'Status',
    accessorKey: 'status',
    sortable: true,
    cell: (item: any) => <MedicineStatusBadge item={item} />
  },
  {
    id: 'lifecycle',
    header: 'Lifecycle',
    accessorKey: 'id',
    cell: (item: any) => {
      const active = isMedicineActive(item);
      return (
        <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            title="View Status Audit History"
            onClick={() => handlers.onHistory(item)}
            className="p-1.5 rounded-lg border border-border bg-card hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
          >
            <History className="w-3.5 h-3.5" />
          </button>
          {active ? (
            <button
              type="button"
              onClick={() => handlers.onDeactivate(item)}
              className="px-2.5 py-1 rounded-lg text-xs font-semibold border border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 transition-colors inline-flex items-center gap-1"
            >
              <PowerOff className="w-3 h-3" /> Deactivate
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handlers.onReactivate(item)}
              className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-[#0878FF] hover:bg-[#0663D6] text-white transition-colors inline-flex items-center gap-1"
            >
              <Power className="w-3 h-3" /> Reactivate
            </button>
          )}
        </div>
      );
    }
  }
];

// 3. Entity Configuration Wrapper

function MedicinePriceDetailsPanel({ medicineId }: { medicineId: string }) {
  const [showHistory, setShowHistory] = useState(false);
  const { data, isLoading } = useQuery({
    queryKey: ['medicine-price-details', medicineId],
    queryFn: async () => {
      const res = await fetch(`${API_URL}/api/warehouse/procurement-prices/${medicineId}`, {
        headers: { 'x-user-id': getActiveUserId(), 'Bypass-Tunnel-Reminder': 'true' }
      });
      if (!res.ok) throw new Error('Failed to load pricing');
      return res.json();
    },
    enabled: Boolean(medicineId),
  });

  if (isLoading) {
    return <div className="text-xs text-muted-foreground py-2">Loading procurement pricing...</div>;
  }

  const app = data?.applicable;
  const prices = data?.prices || [];

  return (
    <div className="border-t border-border pt-4 space-y-3">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-semibold text-foreground flex items-center gap-2">
          <Tag className="w-4 h-4 text-primary" /> Procurement Pricing
        </h4>
        {prices.length > 0 && (
          <button
            type="button"
            onClick={() => setShowHistory(v => !v)}
            className="text-xs font-semibold text-primary hover:underline flex items-center gap-1 cursor-pointer"
          >
            <History className="w-3.5 h-3.5" />
            {showHistory ? 'Hide Price History' : `View Price History (${prices.length})`}
          </button>
        )}
      </div>

      {app?.found ? (
        <div className="grid grid-cols-2 gap-y-3 text-sm p-3 rounded-xl bg-[#00C99A]/5 border border-[#00C99A]/25">
          <div>
            <p className="text-muted-foreground text-xs">Current Applicable Price</p>
            <p className="font-mono font-extrabold text-[#009973] dark:text-[#00C99A] text-base">
              ₱{Number(app.UnitCost).toFixed(2)} / {app.PurchasingUnitName}
            </p>
          </div>
          <div>
            <p className="text-muted-foreground text-xs">Price Status</p>
            <p className="font-bold text-foreground">{app.Status}</p>
          </div>
          <div>
            <p className="text-muted-foreground text-xs">Supplier</p>
            <p className="font-medium text-foreground">{app.SupplierName || 'Standard CHO Contract'}</p>
          </div>
          <div>
            <p className="text-muted-foreground text-xs">Procurement Reference</p>
            <p className="font-mono font-medium text-foreground">{app.ProcurementReference || '-'}</p>
          </div>
          <div className="col-span-2">
            <p className="text-muted-foreground text-xs">Effective Period</p>
            <p className="font-mono text-xs font-medium text-foreground">
              {app.EffectiveFrom} {app.EffectiveTo ? `to ${app.EffectiveTo}` : '(Open-ended)'}
            </p>
          </div>
        </div>
      ) : (
        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-700 dark:text-[#F5A623]">
          No active approved procurement price configured for this medicine yet.
        </div>
      )}

      {showHistory && prices.length > 0 && (
        <div className="border border-border rounded-xl overflow-hidden">
          <table className="w-full text-xs text-left">
            <thead className="bg-muted/60 text-muted-foreground">
              <tr>
                <th className="px-2.5 py-1.5">Effective</th>
                <th className="px-2.5 py-1.5 text-right">Cost</th>
                <th className="px-2.5 py-1.5">Ref</th>
                <th className="px-2.5 py-1.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {prices.map((p: any) => (
                <tr key={p.ProcurementPriceID}>
                  <td className="px-2.5 py-1.5 font-mono">{p.EffectiveFrom}</td>
                  <td className="px-2.5 py-1.5 text-right font-mono font-bold">₱{Number(p.UnitCost).toFixed(2)}</td>
                  <td className="px-2.5 py-1.5">{p.ProcurementReference || '-'}</td>
                  <td className="px-2.5 py-1.5 font-semibold">{p.EffectiveStatus || p.Status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

const getWarehouseHeaders = () => ({
  'Content-Type': 'application/json',
  'x-user-id': getActiveUserId(),
  'Bypass-Tunnel-Reminder': 'true'
});

const PRESET_DEACTIVATION_REASONS = [
  'Discontinued by Supplier',
  'No Longer Procured by CHO',
  'Replaced by New Formulation',
  'Product Recall / Safety Notice',
];

export function MedicineRegistry() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Active' | 'Inactive'>('ALL');
  const [refreshTick, setRefreshTick] = useState(0);

  // Lifecycle Modal States
  const [deactivateTarget, setDeactivateTarget] = useState<any | null>(null);
  const [deactivateReason, setDeactivateReason] = useState('');
  const [deactivateRemarks, setDeactivateRemarks] = useState('');
  const [isDeactivating, setIsDeactivating] = useState(false);

  const [reactivateTarget, setReactivateTarget] = useState<any | null>(null);
  const [reactivateReason, setReactivateReason] = useState('');
  const [isReactivating, setIsReactivating] = useState(false);

  const [historyTarget, setHistoryTarget] = useState<any | null>(null);

  // Operational impact inspection before confirming deactivation
  const { data: impactData, isLoading: impactLoading } = useQuery({
    queryKey: ['medicine-operational-impact', deactivateTarget?.id],
    queryFn: async () => {
      const res = await fetch(`${API_URL}/api/warehouse/medicines/${deactivateTarget.id}/impact`, {
        headers: getWarehouseHeaders()
      });
      if (!res.ok) throw new Error('Failed to inspect operational records');
      return res.json();
    },
    enabled: Boolean(deactivateTarget?.id),
  });

  // Full status audit history query
  const { data: statusHistoryData, isLoading: historyLoading } = useQuery({
    queryKey: ['medicine-status-history', historyTarget?.id],
    queryFn: async () => {
      const res = await fetch(`${API_URL}/api/warehouse/medicines/${historyTarget.id}/status-history`, {
        headers: getWarehouseHeaders()
      });
      if (!res.ok) throw new Error('Failed to load status history');
      return res.json();
    },
    enabled: Boolean(historyTarget?.id),
  });

  const refreshRegistry = () => {
    setRefreshTick((t) => t + 1);
    queryClient.invalidateQueries({ queryKey: ['warehouse-medicines'] });
    queryClient.invalidateQueries({ queryKey: ['warehouse-medicines-active'] });
    queryClient.invalidateQueries({ queryKey: ['warehouse-procurement-prices'] });
  };

  const openDeactivateModal = (med: any) => {
    setDeactivateReason('');
    setDeactivateRemarks('');
    setDeactivateTarget(med);
  };

  const openReactivateModal = (med: any) => {
    setReactivateReason('');
    setReactivateTarget(med);
  };

  const handleConfirmDeactivate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deactivateTarget?.id || !deactivateReason.trim()) {
      toast.error('Please enter a reason for deactivation.');
      return;
    }
    try {
      setIsDeactivating(true);
      const res = await fetch(`${API_URL}/api/warehouse/medicines/${deactivateTarget.id}/deactivate`, {
        method: 'POST',
        headers: getWarehouseHeaders(),
        body: JSON.stringify({
          reason: deactivateReason.trim(),
          remarks: deactivateRemarks.trim() || null
        })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || json.message || 'Failed to deactivate medicine.');
      toast.success(json.message || `${deactivateTarget.productName} deactivated.`);
      setDeactivateTarget(null);
      refreshRegistry();
    } catch (err: any) {
      toast.error(err.message || 'Unable to deactivate medicine.');
    } finally {
      setIsDeactivating(false);
    }
  };

  const handleConfirmReactivate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reactivateTarget?.id) return;
    try {
      setIsReactivating(true);
      const res = await fetch(`${API_URL}/api/warehouse/medicines/${reactivateTarget.id}/reactivate`, {
        method: 'POST',
        headers: getWarehouseHeaders(),
        body: JSON.stringify({
          reason: reactivateReason.trim() || null
        })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || json.message || 'Failed to reactivate medicine.');
      if (json.hasValidProcurementPrice === false) {
        toast.warning(json.message);
      } else {
        toast.success(json.message || `${reactivateTarget.productName} reactivated.`);
      }
      setReactivateTarget(null);
      refreshRegistry();
    } catch (err: any) {
      toast.error(err.message || 'Unable to reactivate medicine.');
    } finally {
      setIsReactivating(false);
    }
  };

  // Fetch Lookups
  const { data: categories = [] } = useQuery({
    queryKey: ['warehouse-categories'],
    queryFn: () => fetch(`${API_URL}/api/warehouse/medicine-categories`).then(res => res.json())
  });
  
  const { data: units = [] } = useQuery({
    queryKey: ['warehouse-units'],
    queryFn: () => fetch(`${API_URL}/api/warehouse/medicine-units`).then(res => res.json())
  });

  const { data: suppliers = [] } = useQuery({
    queryKey: ['warehouse-suppliers'],
    queryFn: () => fetch(`${API_URL}/api/warehouse/suppliers`).then(res => res.json())
  });

  const categoryOptions = [
    { value: '', label: 'None / Unspecified' },
    ...categories.map((c: any) => ({ value: String(c.id), label: c.name || c.categoryName || 'Unnamed Category' })),
  ];
  const unitOptions = units.map((u: any) => ({ value: String(u.id), label: u.name || u.unitName || 'Unnamed Unit' }));
  const supplierOptions = [
    { value: '', label: 'None / Unspecified' },
    ...suppliers.map((s: any) => ({ value: String(s.id), label: s.supplierName || s.name || 'Unnamed Supplier' })),
  ];

  const columns = useMemo(
    () =>
      createColumns({
        onDeactivate: openDeactivateModal,
        onReactivate: openReactivateModal,
        onHistory: (med) => setHistoryTarget(med),
      }),
    []
  );

  const config: EntityConfig<MedicineFormData> = {
    entityName: 'Medicine',
    entityNamePlural: 'Medicines',
    apiEndpoint: '/api/warehouse/medicines',
    icon: Pill,
    columns,
    schema: MedicineSchema,
    formMaxWidth: '4xl',
    
    permissions: {
      canCreate: true,
      canEdit: true,
      canDelete: false,
      canViewDetails: true,
    },

    customToolbar: (
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-card border border-border rounded-xl p-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          {([
            { id: 'ALL', label: 'All Medicines' },
            { id: 'Active', label: 'Active' },
            { id: 'Inactive', label: 'Inactive' },
          ] as const).map((tab) => {
            const selected = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  selected
                    ? 'bg-[#0878FF] text-white shadow-sm'
                    : 'bg-muted/60 text-muted-foreground hover:text-foreground hover:bg-muted'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
        <p className="text-xs text-muted-foreground">
          {statusFilter === 'Inactive'
            ? 'Showing deactivated medicines preserved for historical audit & reactivation.'
            : 'Medicines are never deleted—use Deactivate to retire items cleanly while keeping audit history.'}
        </p>
      </div>
    ),

    filterData: (items: any[]) => {
      if (statusFilter === 'ALL') return items;
      if (statusFilter === 'Active') return items.filter((item) => isMedicineActive(item));
      return items.filter((item) => !isMedicineActive(item));
    },

    renderMobileCard: (entity: any, actions) => {
      const active = isMedicineActive(entity);
      return (
        <div
          key={entity.id}
          onClick={actions.onView}
          className="bg-card border border-border rounded-xl p-4 space-y-3 shadow-sm active:scale-[0.99] transition-transform"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold text-sm text-foreground">{entity.productName || entity.genericName}</span>
                <MedicineStatusBadge item={entity} />
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                {entity.medicineCode || 'No Code'} {entity.categoryName ? `• ${entity.categoryName}` : ''}
              </p>
            </div>
            <div className="text-right shrink-0">
              {entity.activeUnitCost != null ? (
                <span className="font-mono text-xs font-bold text-[#009973] dark:text-[#00C99A]">
                  ₱{Number(entity.activeUnitCost).toFixed(2)}
                </span>
              ) : (
                <span className="text-[11px] text-muted-foreground">No Price</span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground bg-muted/40 rounded-lg p-2.5">
            <div><span className="block text-[10px] uppercase tracking-wider">Unit</span><span className="font-medium text-foreground">{entity.unitName || '-'}</span></div>
            <div><span className="block text-[10px] uppercase tracking-wider">Supplier</span><span className="font-medium text-foreground truncate block">{entity.supplierName || '-'}</span></div>
          </div>

          <div className="flex items-center gap-2 pt-1 flex-wrap" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={actions.onView}
              className="flex-1 min-w-[80px] h-9 px-3 rounded-lg border border-border bg-background hover:bg-muted text-xs font-semibold inline-flex items-center justify-center gap-1.5"
            >
              <Eye className="w-3.5 h-3.5" /> View
            </button>
            {active ? (
              <>
                <button
                  type="button"
                  onClick={actions.onEdit}
                  className="flex-1 min-w-[80px] h-9 px-3 rounded-lg border border-border bg-background hover:bg-muted text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <EditIcon className="w-3.5 h-3.5" /> Edit
                </button>
                <button
                  type="button"
                  onClick={() => openDeactivateModal(entity)}
                  className="flex-1 min-w-[105px] h-9 px-3 rounded-lg border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <PowerOff className="w-3.5 h-3.5" /> Deactivate
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setHistoryTarget(entity)}
                  className="flex-1 min-w-[90px] h-9 px-3 rounded-lg border border-border bg-background hover:bg-muted text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <History className="w-3.5 h-3.5" /> History
                </button>
                <button
                  type="button"
                  onClick={() => openReactivateModal(entity)}
                  className="flex-1 min-w-[105px] h-9 px-3 rounded-lg bg-[#0878FF] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <Power className="w-3.5 h-3.5" /> Reactivate
                </button>
              </>
            )}
          </div>
        </div>
      );
    },

    renderForm: (methods) => {
      const { register, watch, formState: { errors } } = methods;
      const editingId = watch('id');
      const currentStatus = watch('status') || 'Active';
      
      return (
        <div className="space-y-8">
          <Section title="General Information" description="Basic medicine details." headerAction={<Pill className="w-5 h-5 text-muted-foreground" />}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <TextInput label="Medicine Code" placeholder="Auto-generated if blank" {...register('medicineCode')} error={errors.medicineCode?.message as string} />
              <TextInput label="Generic Name" placeholder="International Nonproprietary Name" {...register('genericName')} error={errors.genericName?.message as string} required />
              <TextInput label="Brand Name" placeholder="Trade Name" {...register('brandName')} error={errors.brandName?.message as string} />
              <TextInput label="Scientific Name" placeholder="Chemical Name" {...register('scientificName')} error={errors.scientificName?.message as string} />
              
              <SelectBox label="Category" {...register('categoryId')} options={categoryOptions} placeholder="Optional: Select Category..." error={errors.categoryId?.message as string} />
              <SelectBox label="Base Unit" required {...register('unitId')} options={unitOptions} placeholder="Select Base Unit..." error={errors.unitId?.message as string} />
              <SelectBox label="Primary Supplier" {...register('supplierId')} options={supplierOptions} placeholder="Optional: Select Supplier..." error={errors.supplierId?.message as string} />
              
              <TextInput label="Manufacturer" placeholder="Manufacturer Name" {...register('manufacturer')} error={errors.manufacturer?.message as string} />
              <TextInput label="Country of Origin" placeholder="Country" {...register('countryOfOrigin')} error={errors.countryOfOrigin?.message as string} />
              
              <div className="md:col-span-2">
                <TextInput label="Description" placeholder="Additional details" {...register('medicineDescription')} error={errors.medicineDescription?.message as string} />
              </div>
            </div>
          </Section>

          <Section title="Medical Information" description="Clinical details." headerAction={<Activity className="w-5 h-5 text-muted-foreground" />}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <TextInput label="Strength" placeholder="e.g. 500" {...register('strength')} error={errors.strength?.message as string} />
              <TextInput label="Strength Unit" placeholder="e.g. mg, ml" {...register('strengthUnit')} error={errors.strengthUnit?.message as string} />
              <TextInput label="Dosage Form" placeholder="e.g. Tablet, Syrup" {...register('dosageForm')} error={errors.dosageForm?.message as string} />
              <TextInput label="Route of Administration" placeholder="e.g. Oral, IV" {...register('routeOfAdministration')} error={errors.routeOfAdministration?.message as string} />
              <TextInput label="Classification" placeholder="e.g. Antibiotic" {...register('classification')} error={errors.classification?.message as string} />
              
              <div className="md:col-span-2 grid grid-cols-2 gap-4 mt-4">
                <div className="flex items-center space-x-2"><input type="checkbox" id="prescriptionRequired" className="w-4 h-4 text-primary rounded border-input" {...register('prescriptionRequired')} /><label htmlFor="prescriptionRequired" className="text-sm font-medium">Prescription Required</label></div>
                <div className="flex items-center space-x-2"><input type="checkbox" id="controlledDrug" className="w-4 h-4 text-primary rounded border-input" {...register('controlledDrug')} /><label htmlFor="controlledDrug" className="text-sm font-medium">Controlled Drug</label></div>
                <div className="flex items-center space-x-2"><input type="checkbox" id="highAlertMedication" className="w-4 h-4 text-primary rounded border-input" {...register('highAlertMedication')} /><label htmlFor="highAlertMedication" className="text-sm font-medium">High Alert Medication</label></div>
                <div className="flex items-center space-x-2"><input type="checkbox" id="lasa" className="w-4 h-4 text-primary rounded border-input" {...register('lasa')} /><label htmlFor="lasa" className="text-sm font-medium">LASA (Look-Alike Sound-Alike)</label></div>
                <div className="flex items-center space-x-2"><input type="checkbox" id="essentialMedicine" className="w-4 h-4 text-primary rounded border-input" {...register('essentialMedicine')} /><label htmlFor="essentialMedicine" className="text-sm font-medium">Essential Medicine</label></div>
              </div>
            </div>
          </Section>

          <Section title="Inventory Settings" description="Stock management configurations." headerAction={<Archive className="w-5 h-5 text-muted-foreground" />}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <TextInput label="Minimum Stock" type="number" {...register('minimumStock')} error={errors.minimumStock?.message as string} />
              <TextInput label="Maximum Stock" type="number" {...register('maximumStock')} error={errors.maximumStock?.message as string} />
              <TextInput label="Reorder Level" type="number" {...register('reorderLevel')} error={errors.reorderLevel?.message as string} />
              <TextInput label="Reorder Quantity" type="number" {...register('reorderQuantity')} error={errors.reorderQuantity?.message as string} />
              <TextInput label="Shelf Life (Months)" type="number" {...register('shelfLifeMonths')} error={errors.shelfLifeMonths?.message as string} />
              
              <div className="md:col-span-2 grid grid-cols-2 gap-4 mt-4">
                <div className="flex items-center space-x-2"><input type="checkbox" id="fefoEnabled" className="w-4 h-4 text-primary rounded border-input" {...register('fefoEnabled')} /><label htmlFor="fefoEnabled" className="text-sm font-medium">FEFO Enabled</label></div>
                <div className="flex items-center space-x-2"><input type="checkbox" id="allowNegativeStock" className="w-4 h-4 text-primary rounded border-input" {...register('allowNegativeStock')} /><label htmlFor="allowNegativeStock" className="text-sm font-medium">Allow Negative Stock</label></div>
                <div className="flex items-center space-x-2"><input type="checkbox" id="trackBatchNumbers" className="w-4 h-4 text-primary rounded border-input" {...register('trackBatchNumbers')} /><label htmlFor="trackBatchNumbers" className="text-sm font-medium">Track Batch Numbers</label></div>
                <div className="flex items-center space-x-2"><input type="checkbox" id="trackExpirationDates" className="w-4 h-4 text-primary rounded border-input" {...register('trackExpirationDates')} /><label htmlFor="trackExpirationDates" className="text-sm font-medium">Track Expiration Dates</label></div>
              </div>
            </div>
          </Section>

          <Section title="Identification" description="Barcodes and references." headerAction={<Fingerprint className="w-5 h-5 text-muted-foreground" />}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <TextInput label="Barcode" placeholder="EAN / UPC" {...register('barcode')} error={errors.barcode?.message as string} />
              <TextInput label="Internal Reference" placeholder="SKU" {...register('internalReferenceNumber')} error={errors.internalReferenceNumber?.message as string} />
            </div>
          </Section>

          <Section title="Lifecycle Status" headerAction={<ToggleLeft className="w-5 h-5 text-muted-foreground" />}>
            {editingId ? (
              <div className="p-3.5 rounded-lg border border-border bg-muted/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-semibold text-foreground block">Current Status: {currentStatus}</span>
                  <span className="text-muted-foreground">Status transitions require Deactivate or Reactivate actions so reasons and inventory impact are audited.</span>
                </div>
                <MedicineStatusBadge item={{ status: currentStatus }} />
              </div>
            ) : (
              <SelectBox label="Initial Status" {...register('status')} options={[
                { value: 'Active', label: 'Active' },
              ]} />
            )}
          </Section>
        </div>
      );
    },

    renderDetails: (entity: any, helpers) => {
      const active = isMedicineActive(entity);
      return (
        <div className="space-y-6 mt-4">
          <div className="flex items-center justify-between gap-2 flex-wrap bg-muted/40 border border-border rounded-xl p-3">
            <div className="flex items-center gap-2">
              <MedicineStatusBadge item={entity} />
              {!active && entity.deactivatedAt && (
                <span className="text-xs text-muted-foreground">
                  Deactivated {new Date(entity.deactivatedAt).toLocaleDateString()}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  helpers?.onClose();
                  setHistoryTarget(entity);
                }}
                className="px-3 py-1.5 rounded-lg border border-border bg-background hover:bg-muted text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <History className="w-3.5 h-3.5" /> Lifecycle History
              </button>
              {active ? (
                <button
                  type="button"
                  onClick={() => {
                    helpers?.onClose();
                    openDeactivateModal(entity);
                  }}
                  className="px-3 py-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <PowerOff className="w-3.5 h-3.5" /> Deactivate Medicine
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    helpers?.onClose();
                    openReactivateModal(entity);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#0878FF] hover:bg-[#0663D6] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Power className="w-3.5 h-3.5" /> Reactivate Medicine
                </button>
              )}
            </div>
          </div>

          {!active && entity.deactivationReason && (
            <div className="p-3.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-100/70 dark:bg-zinc-800/60 text-xs space-y-1">
              <p className="font-semibold text-foreground">Deactivation Reason: {entity.deactivationReason}</p>
              {entity.deactivationRemarks && <p className="text-muted-foreground">Remarks: {entity.deactivationRemarks}</p>}
              {entity.deactivatedByName && <p className="text-muted-foreground">Deactivated by {entity.deactivatedByName}</p>}
            </div>
          )}

          <div className="p-4 bg-muted/50 rounded-lg border border-border space-y-6">
            
            <div>
              <h4 className="text-sm font-semibold text-foreground mb-4 flex items-center gap-2">
                <Pill className="w-4 h-4 text-primary" /> Medicine Information
              </h4>
              <div className="grid grid-cols-2 gap-y-4 text-sm">
                <div className="col-span-2"><p className="text-muted-foreground">Product Name</p><p className="font-bold text-foreground text-base">{entity.productName}</p></div>
                <div><p className="text-muted-foreground">Medicine Code</p><p className="font-medium text-foreground">{entity.medicineCode || '-'}</p></div>
                <div><p className="text-muted-foreground">Generic Name</p><p className="font-medium text-foreground">{entity.genericName}</p></div>
                <div><p className="text-muted-foreground">Category</p><p className="font-medium text-foreground">{entity.categoryName || '-'}</p></div>
                <div><p className="text-muted-foreground">Unit</p><p className="font-medium text-foreground">{entity.unitName || '-'}</p></div>
                <div><p className="text-muted-foreground">Supplier</p><p className="font-medium text-foreground">{entity.supplierName || '-'}</p></div>
                <div><p className="text-muted-foreground">Status</p><p className="font-medium text-foreground">{entity.status}</p></div>
              </div>
            </div>

            <div className="border-t border-border pt-4">
              <h4 className="text-sm font-semibold text-foreground mb-4 flex items-center gap-2">
                <Activity className="w-4 h-4 text-primary" /> Medical Details
              </h4>
              <div className="grid grid-cols-2 gap-y-4 text-sm">
                <div><p className="text-muted-foreground">Strength</p><p className="font-medium text-foreground">{entity.strength || '-'} {entity.strengthUnit || ''}</p></div>
                <div><p className="text-muted-foreground">Dosage Form</p><p className="font-medium text-foreground">{entity.dosageForm || '-'}</p></div>
                <div><p className="text-muted-foreground">Route</p><p className="font-medium text-foreground">{entity.routeOfAdministration || '-'}</p></div>
                <div><p className="text-muted-foreground">Prescription</p><p className="font-medium text-foreground">{entity.prescriptionRequired ? 'Yes' : 'No'}</p></div>
                <div><p className="text-muted-foreground">High Alert</p><p className="font-medium text-foreground">{entity.highAlertMedication ? 'Yes' : 'No'}</p></div>
                <div><p className="text-muted-foreground">LASA</p><p className="font-medium text-foreground">{entity.lasa ? 'Yes' : 'No'}</p></div>
              </div>
            </div>

            <div className="border-t border-border pt-4">
              <h4 className="text-sm font-semibold text-foreground mb-4 flex items-center gap-2">
                <Archive className="w-4 h-4 text-primary" /> Inventory Settings
              </h4>
              <div className="grid grid-cols-2 gap-y-4 text-sm">
                <div><p className="text-muted-foreground">Min Stock</p><p className="font-medium text-foreground">{entity.minimumStock}</p></div>
                <div><p className="text-muted-foreground">Max Stock</p><p className="font-medium text-foreground">{entity.maximumStock || '-'}</p></div>
                <div><p className="text-muted-foreground">Reorder Level</p><p className="font-medium text-foreground">{entity.reorderLevel}</p></div>
                <div><p className="text-muted-foreground">Reorder Qty</p><p className="font-medium text-foreground">{entity.reorderQuantity || '-'}</p></div>
                <div><p className="text-muted-foreground">Track Batch</p><p className="font-medium text-foreground">{entity.trackBatchNumbers ? 'Yes' : 'No'}</p></div>
                <div><p className="text-muted-foreground">Track Expiry</p><p className="font-medium text-foreground">{entity.trackExpirationDates ? 'Yes' : 'No'}</p></div>
              </div>
            </div>

            {entity.id && <MedicinePriceDetailsPanel medicineId={String(entity.id)} />}

          </div>
        </div>
      );
    }
  };

  return (
    <>
      <EntityPage<MedicineFormData> key={refreshTick} config={config} />

      {/* Deactivate Confirmation Modal */}
      {deactivateTarget && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-card border border-border rounded-t-2xl sm:rounded-2xl w-full sm:max-w-lg max-h-[92vh] overflow-y-auto shadow-2xl">
            <div className="p-5 border-b border-border flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-foreground">Deactivate Medicine?</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {deactivateTarget.productName} {deactivateTarget.medicineCode ? `(${deactivateTarget.medicineCode})` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !isDeactivating && setDeactivateTarget(null)}
                className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmDeactivate} className="p-5 space-y-4">
              <p className="text-sm text-muted-foreground leading-relaxed">
                Are you sure you want to deactivate <strong className="text-foreground">{deactivateTarget.productName}</strong>? This medicine will be excluded from new medicine selection, but its existing inventory and historical transactions will remain available for auditing.
              </p>

              {/* Operational Impact Warning */}
              <div className="rounded-xl border border-border bg-muted/40 p-3.5 space-y-2">
                <div className="text-xs font-bold text-foreground flex items-center gap-1.5">
                  <Archive className="w-3.5 h-3.5 text-[#0878FF]" />
                  Operational Record Check
                </div>
                {impactLoading ? (
                  <div className="flex items-center gap-2 text-xs text-muted-foreground py-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Inspecting warehouse, pharmacy, BHW stock & pending transactions...
                  </div>
                ) : impactData?.hasOperationalImpact ? (
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-amber-700 dark:text-amber-300">
                      Medicine Has Existing Operational Records — existing stock, reservations, and pending workflows will be preserved safely:
                    </p>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      {impactData.impact.warehouseStock > 0 && (
                        <div className="bg-card border border-border rounded-lg p-2"><span className="text-muted-foreground block">Warehouse Stock</span><span className="font-bold text-foreground">{impactData.impact.warehouseStock} units</span></div>
                      )}
                      {impactData.impact.activeReservations > 0 && (
                        <div className="bg-card border border-border rounded-lg p-2"><span className="text-muted-foreground block">Active Reservations</span><span className="font-bold text-foreground">{impactData.impact.activeReservations} units</span></div>
                      )}
                      {impactData.impact.pendingStockRequests > 0 && (
                        <div className="bg-card border border-border rounded-lg p-2"><span className="text-muted-foreground block">Pending Requests</span><span className="font-bold text-foreground">{impactData.impact.pendingStockRequests}</span></div>
                      )}
                      {impactData.impact.pendingDistributions > 0 && (
                        <div className="bg-card border border-border rounded-lg p-2"><span className="text-muted-foreground block">Pending Distributions</span><span className="font-bold text-foreground">{impactData.impact.pendingDistributions} ({impactData.impact.stockInTransit} in transit)</span></div>
                      )}
                      {impactData.impact.pharmacyStock > 0 && (
                        <div className="bg-card border border-border rounded-lg p-2"><span className="text-muted-foreground block">Pharmacy Stock</span><span className="font-bold text-foreground">{impactData.impact.pharmacyStock} units</span></div>
                      )}
                      {impactData.impact.bhwStock > 0 && (
                        <div className="bg-card border border-border rounded-lg p-2"><span className="text-muted-foreground block">BHW Stock</span><span className="font-bold text-foreground">{impactData.impact.bhwStock} units</span></div>
                      )}
                      {impactData.impact.draftDeliveryReceipts > 0 && (
                        <div className="bg-card border border-border rounded-lg p-2"><span className="text-muted-foreground block">Draft DRs</span><span className="font-bold text-foreground">{impactData.impact.draftDeliveryReceipts}</span></div>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" /> No active stock, reservations, or pending transactions detected.
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-foreground block">
                  Reason for deactivation <span className="text-rose-500">*</span>
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {PRESET_DEACTIVATION_REASONS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setDeactivateReason(preset)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors ${
                        deactivateReason === preset
                          ? 'bg-[#0878FF] text-white border-[#0878FF]'
                          : 'bg-muted/60 text-muted-foreground border-border hover:text-foreground'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  required
                  value={deactivateReason}
                  onChange={(e) => setDeactivateReason(e.target.value)}
                  placeholder="Enter mandatory deactivation reason..."
                  className="w-full h-10 px-3 rounded-lg border border-input bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-[#0878FF]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground block">Optional Remarks</label>
                <textarea
                  rows={2}
                  value={deactivateRemarks}
                  onChange={(e) => setDeactivateRemarks(e.target.value)}
                  placeholder="Additional notes, replacement medicine reference, or CHO memo number..."
                  className="w-full p-3 rounded-lg border border-input bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-[#0878FF]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  disabled={isDeactivating}
                  onClick={() => setDeactivateTarget(null)}
                  className="h-10 px-4 rounded-lg border border-border bg-background hover:bg-muted text-sm font-semibold text-foreground"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isDeactivating || !deactivateReason.trim()}
                  className="h-10 px-4 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2"
                >
                  {isDeactivating && <Loader2 className="w-4 h-4 animate-spin" />}
                  Confirm Deactivation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reactivate Modal */}
      {reactivateTarget && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-card border border-border rounded-t-2xl sm:rounded-2xl w-full sm:max-w-md shadow-2xl">
            <div className="p-5 border-b border-border flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#0878FF]/15 text-[#0878FF] flex items-center justify-center shrink-0">
                  <Power className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-foreground">Reactivate Medicine?</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">{reactivateTarget.productName}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !isReactivating && setReactivateTarget(null)}
                className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmReactivate} className="p-5 space-y-4">
              {reactivateTarget.deactivationReason && (
                <div className="p-3 rounded-xl border border-border bg-muted/40 text-xs space-y-1">
                  <span className="text-muted-foreground uppercase tracking-wider text-[10px] font-bold">Previous Deactivation Reason</span>
                  <p className="font-semibold text-foreground">{reactivateTarget.deactivationReason}</p>
                  {reactivateTarget.deactivatedAt && (
                    <p className="text-muted-foreground">Deactivated on {new Date(reactivateTarget.deactivatedAt).toLocaleDateString()}</p>
                  )}
                </div>
              )}

              <p className="text-xs text-muted-foreground leading-relaxed">
                Reactivating restores eligibility for new Delivery Receipts, Stock Requests, Distributions, and Dispensing. Expired procurement prices will <strong className="text-foreground">NOT</strong> be reactivated automatically.
              </p>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground block">Reactivation Reason (Optional)</label>
                <input
                  type="text"
                  value={reactivateReason}
                  onChange={(e) => setReactivateReason(e.target.value)}
                  placeholder="e.g. New CHO procurement contract awarded..."
                  className="w-full h-10 px-3 rounded-lg border border-input bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-[#0878FF]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  disabled={isReactivating}
                  onClick={() => setReactivateTarget(null)}
                  className="h-10 px-4 rounded-lg border border-border bg-background hover:bg-muted text-sm font-semibold text-foreground"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isReactivating}
                  className="h-10 px-4 rounded-lg bg-[#0878FF] hover:bg-[#0663D6] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2"
                >
                  {isReactivating && <Loader2 className="w-4 h-4 animate-spin" />}
                  Confirm Reactivation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Status Audit History Modal */}
      {historyTarget && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-card border border-border rounded-t-2xl sm:rounded-2xl w-full sm:max-w-xl max-h-[90vh] flex flex-col shadow-2xl">
            <div className="p-5 border-b border-border flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                  <History className="w-4 h-4 text-[#0878FF]" />
                  Lifecycle Audit History
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">{historyTarget.productName}</p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryTarget(null)}
                className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {historyLoading ? (
                <div className="flex items-center gap-2 text-sm text-muted-foreground py-6 justify-center">
                  <Loader2 className="w-4 h-4 animate-spin" /> Loading status transition audit trail...
                </div>
              ) : (
                <>
                  {statusHistoryData?.impact && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                      <div className="bg-muted/40 border border-border rounded-lg p-2.5"><span className="text-muted-foreground block">Warehouse</span><span className="font-bold text-foreground">{statusHistoryData.impact.warehouseStock}</span></div>
                      <div className="bg-muted/40 border border-border rounded-lg p-2.5"><span className="text-muted-foreground block">Reservations</span><span className="font-bold text-foreground">{statusHistoryData.impact.activeReservations}</span></div>
                      <div className="bg-muted/40 border border-border rounded-lg p-2.5"><span className="text-muted-foreground block">Pharmacy</span><span className="font-bold text-foreground">{statusHistoryData.impact.pharmacyStock}</span></div>
                      <div className="bg-muted/40 border border-border rounded-lg p-2.5"><span className="text-muted-foreground block">BHW</span><span className="font-bold text-foreground">{statusHistoryData.impact.bhwStock}</span></div>
                    </div>
                  )}

                  {(!statusHistoryData?.auditLogs || statusHistoryData.auditLogs.length === 0) ? (
                    <div className="text-center py-6 text-xs text-muted-foreground border border-dashed border-border rounded-xl">
                      No deactivation or reactivation transitions recorded yet for this medicine.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {statusHistoryData.auditLogs.map((log: any) => (
                        <div key={log.StatusAuditID} className="p-3.5 rounded-xl border border-border bg-muted/25 space-y-1.5 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className={`px-2 py-0.5 rounded-full font-bold text-[11px] ${
                              log.EventType === 'DEACTIVATED'
                                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                : 'bg-[#0878FF]/15 text-[#0878FF]'
                            }`}>
                              {log.EventType} ({log.PreviousStatus} → {log.NewStatus})
                            </span>
                            <span className="text-muted-foreground flex items-center gap-1">
                              <Clock className="w-3 h-3" /> {new Date(log.PerformedAt).toLocaleString()}
                            </span>
                          </div>
                          <p className="font-semibold text-foreground">{log.Reason}</p>
                          {log.Remarks && <p className="text-muted-foreground">{log.Remarks}</p>}
                          <p className="text-[11px] text-muted-foreground">
                            By: {log.PerformedByName || log.PerformedByUsername || `User #${log.PerformedByUserID}`}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
