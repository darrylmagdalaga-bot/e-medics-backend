import React, { useEffect, useMemo, useState } from 'react';
import { z } from 'zod';
import { useFieldArray, useWatch } from 'react-hook-form';
import { Truck, Search, Plus, Trash2, Calendar, FileText, Package, CheckCircle2, Clock, ArrowRight, ArrowLeft, Tag, AlertTriangle, ShieldCheck, RotateCcw } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { EntityPage } from '../../../../components/framework/EntityPage';
import { EntityConfig } from '../../../../components/framework/types';
import { TextInput } from '../../../../components/forms/TextInput';
import { SelectBox } from '../../../../components/forms/SelectBox';
import { SearchableSelect } from '../../../../components/forms/SearchableSelect';
import { DatePickerField } from '../../../../components/forms/DatePickerField';
import { Section } from '../../../../components/layout/Section';
import { Column } from '../../../../components/tables/EnterpriseTable';
import { API_URL, getActiveUserId } from '../../../../app/api-config';

// 1. Zod Schemas
const DeliveryReceiptItemSchema = z.object({
  itemId: z.string().nullish(),
  medicineId: z.string().min(1, "Medicine is required"),
  batchNumber: z.string().nullish(),
  expiryDate: z.string().nullish(),
  unitCost: z.preprocess((v) => (v === "" || v === null || v === undefined ? 0 : v), z.coerce.number().min(0, "Cost cannot be negative")).default(0),
  quantityReceived: z.coerce.number().min(1, "Qty must be > 0"),
  purchasingUnitId: z.any().nullish(),
  unitConversionFactor: z.coerce.number().optional(),
  procurementPriceId: z.any().nullish(),
  originalUnitCost: z.any().nullish(),
  priceSource: z.string().nullish(),
  priceState: z.string().nullish(),
  priceEffectiveFrom: z.string().nullish(),
  priceProcurementRef: z.string().nullish(),
  isPriceOverride: z.boolean().optional(),
  priceOverrideReason: z.string().nullish(),
});

const DeliveryReceiptSchema = z.object({
  id: z.string().optional(),
  referenceNumber: z.string().nullish(),
  supplierId: z.string().min(1, "Supplier is required"),
  purchaseOrderNumber: z.string().nullish(),
  invoiceNumber: z.string().nullish(),
  deliveryDate: z.string().min(1, "Delivery Date is required"),
  status: z.enum(['Draft', 'Received', 'Void']).default('Draft'),
  remarks: z.string().nullish(),
  items: z.array(DeliveryReceiptItemSchema).min(1, "At least one item is required")
}).superRefine((data, ctx) => {
  data.items.forEach((item, idx) => {
    if (item.isPriceOverride) {
      if (!item.unitCost || Number(item.unitCost) <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Override Unit Cost must be > 0",
          path: ['items', idx, 'unitCost']
        });
      }
      if (!item.priceOverrideReason || !String(item.priceOverrideReason).trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Override Reason is required",
          path: ['items', idx, 'priceOverrideReason']
        });
      }
    } else if (data.status === 'Received' && item.priceSource !== 'APPROVED_PROCUREMENT') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Missing approved procurement price. Save as Draft or use Override Price.",
        path: ['items', idx, 'unitCost']
      });
    }
  });
});

type DeliveryReceiptFormData = z.infer<typeof DeliveryReceiptSchema>;

// 2. Table Columns
const columns: Column<DeliveryReceiptFormData>[] = [
  { id: 'referenceNumber', header: 'DR Number', accessorKey: 'referenceNumber', sortable: true },
  { id: 'supplierName', header: 'Supplier', accessorKey: 'supplierName', sortable: true },
  { id: 'deliveryDate', header: 'Delivery Date', accessorKey: 'deliveryDate', sortable: true },
  { id: 'itemCount', header: 'Items', accessorKey: 'itemCount' },
  { id: 'grandTotal', header: 'Grand Total', accessorKey: 'grandTotal' },
  { id: 'status', header: 'Status', accessorKey: 'status', sortable: true }
];

// Helper component for Line Items with full Desktop, Tablet, and Mobile responsiveness
function LineItemsForm({ control, register, errors, setValue, supplierId, deliveryDate, procurementReference }: any) {
  const { fields, append, remove } = useFieldArray({ control, name: 'items' });
  const items = useWatch({ control, name: 'items' });
  const [resolvingRow, setResolvingRow] = useState<Record<number, boolean>>({});

  const { data: medicines = [] } = useQuery({
    queryKey: ['warehouse-medicines-active'],
    queryFn: () => fetch(`${API_URL}/api/warehouse/medicines?activeOnly=true`, {
      headers: { 'x-user-id': getActiveUserId(), 'Bypass-Tunnel-Reminder': 'true' }
    }).then(res => res.json())
  });

  const resolvePriceForRow = async (index: number, medId: string, resetOverride = false) => {
    if (!medId) return;
    setResolvingRow(prev => ({ ...prev, [index]: true }));
    try {
      const params = new URLSearchParams({ medicineId: String(medId) });
      if (supplierId) params.set('supplierId', String(supplierId));
      if (procurementReference) params.set('procurementReference', String(procurementReference));
      if (deliveryDate) params.set('effectiveDate', String(deliveryDate).slice(0, 10));

      const res = await fetch(`${API_URL}/api/warehouse/procurement-prices/applicable?${params.toString()}`, {
        headers: { 'x-user-id': getActiveUserId(), 'Bypass-Tunnel-Reminder': 'true' }
      });
      const data = await res.json();

      if (data?.found) {
        setValue(`items.${index}.unitCost`, Number(data.NormalizedBaseUnitCost), { shouldValidate: true, shouldDirty: true });
        setValue(`items.${index}.originalUnitCost`, Number(data.NormalizedBaseUnitCost), { shouldDirty: true });
        setValue(`items.${index}.procurementPriceId`, data.ProcurementPriceID, { shouldDirty: true });
        setValue(`items.${index}.purchasingUnitId`, data.UnitID, { shouldDirty: true });
        setValue(`items.${index}.unitConversionFactor`, Number(data.UnitConversionFactor || 1), { shouldDirty: true });
        setValue(`items.${index}.priceSource`, 'APPROVED_PROCUREMENT', { shouldDirty: true });
        setValue(`items.${index}.priceState`, 'ACTIVE', { shouldDirty: true });
        setValue(`items.${index}.priceEffectiveFrom`, data.EffectiveFrom || '', { shouldDirty: true });
        setValue(`items.${index}.priceProcurementRef`, data.ProcurementReference || '', { shouldDirty: true });
        if (resetOverride) {
          setValue(`items.${index}.isPriceOverride`, false, { shouldValidate: true, shouldDirty: true });
          setValue(`items.${index}.priceOverrideReason`, '', { shouldDirty: true });
        }
      } else {
        setValue(`items.${index}.procurementPriceId`, null, { shouldDirty: true });
        setValue(`items.${index}.originalUnitCost`, null, { shouldDirty: true });
        setValue(`items.${index}.priceSource`, 'UNSPECIFIED', { shouldDirty: true });
        setValue(`items.${index}.priceState`, data?.priceState || 'MISSING', { shouldDirty: true });
        setValue(`items.${index}.priceEffectiveFrom`, '', { shouldDirty: true });
        setValue(`items.${index}.priceProcurementRef`, '', { shouldDirty: true });
        if (resetOverride || !items?.[index]?.isPriceOverride) {
          setValue(`items.${index}.unitCost`, 0, { shouldValidate: true, shouldDirty: true });
        }
        if (resetOverride) {
          setValue(`items.${index}.isPriceOverride`, false, { shouldValidate: true, shouldDirty: true });
          setValue(`items.${index}.priceOverrideReason`, '', { shouldDirty: true });
        }
      }
    } catch {
      // Non-blocking fallback
    } finally {
      setResolvingRow(prev => ({ ...prev, [index]: false }));
    }
  };

  // Re-evaluate non-overridden rows if Supplier, Delivery Date, or Control Ref changes
  useEffect(() => {
    if (!Array.isArray(items)) return;
    items.forEach((it: any, idx: number) => {
      if (it?.medicineId && !it?.isPriceOverride) {
        resolvePriceForRow(idx, String(it.medicineId), false);
      }
    });
  }, [supplierId, deliveryDate, procurementReference]);

  const medicineOptions = useMemo(() => {
    return medicines.map((m: any) => ({
      value: String(m.id),
      label: m.productName,
      subtitle: m.genericName && m.genericName !== m.productName ? `Generic: ${m.genericName}` : (m.genericName || undefined),
      badge: m.unitName || (m.dosageForm ? m.dosageForm : undefined)
    }));
  }, [medicines]);

  const getMedicineInfo = (id: string) => medicines.find((m: any) => String(m.id) === String(id));

  const totalItemsCount = fields.length;
  const totalUnits = items?.reduce((sum: number, item: any) => sum + (Number(item?.quantityReceived) || 0), 0) || 0;
  const grandTotal = items?.reduce((sum: number, item: any) => sum + ((Number(item?.quantityReceived) || 0) * (Number(item?.unitCost) || 0)), 0) || 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border pb-3">
        <div>
          <h3 className="text-base font-semibold text-foreground flex items-center gap-2">
            <Package className="w-5 h-5 text-primary" />
            Received Items ({totalItemsCount})
          </h3>
          <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
            Add medicines, batch numbers, and quantities received from this delivery.
          </p>
        </div>
        <button
          type="button"
          onClick={() => append({ medicineId: '', unitCost: '' as any, quantityReceived: 1, batchNumber: '', expiryDate: '' })}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-primary/10 hover:bg-primary/20 text-primary text-xs sm:text-sm font-semibold transition-all border border-primary/20 shrink-0 w-full sm:w-auto"
        >
          <Plus className="w-4 h-4" /> Add Item
        </button>
      </div>

      {/* Empty State */}
      {fields.length === 0 && (
        <div className="flex flex-col items-center justify-center p-8 border-2 border-dashed border-border rounded-xl bg-muted/10 text-center">
          <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center text-primary mb-3">
            <Package className="w-6 h-6" />
          </div>
          <h4 className="text-sm font-semibold text-foreground">No items added yet</h4>
          <p className="text-xs text-muted-foreground mt-1 max-w-xs">
            Start adding the medicines included in this delivery receipt.
          </p>
          <button
            type="button"
            onClick={() => append({ medicineId: '', unitCost: '' as any, quantityReceived: 1, batchNumber: '', expiryDate: '' })}
            className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs sm:text-sm font-medium hover:opacity-90 transition-all shadow-sm"
          >
            <Plus className="w-4 h-4" /> Add First Item
          </button>
        </div>
      )}

      {/* Desktop View Table Layout (Hidden on Mobile & Tablet) */}
      <div className="hidden xl:block space-y-3">
        {fields.length > 0 && (
          <div className="grid grid-cols-12 gap-3 px-3 py-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider bg-muted/40 rounded-lg border border-border">
            <div className="col-span-4">Medicine</div>
            <div className="col-span-2">Unit Cost (Opt.)</div>
            <div className="col-span-1">Qty</div>
            <div className="col-span-2">Batch No.</div>
            <div className="col-span-2">Expiry Date</div>
            <div className="col-span-1 text-right pr-2">Action</div>
          </div>
        )}

        {fields.map((field, index) => {
          const rowItem = items?.[index] || {};
          const currentMedId = rowItem.medicineId;
          const medInfo = getMedicineInfo(currentMedId);
          const needsBatch = medInfo?.trackBatchNumbers;
          const needsExpiry = medInfo?.trackExpirationDates;
          const rowQty = Number(rowItem.quantityReceived) || 0;
          const rowCost = Number(rowItem.unitCost) || 0;
          const rowSubtotal = rowQty * rowCost;
          const isApprovedAuto = rowItem.priceSource === 'APPROVED_PROCUREMENT' && !rowItem.isPriceOverride;
          const isOverride = Boolean(rowItem.isPriceOverride);
          const isMissingPrice = Boolean(currentMedId) && !isApprovedAuto && !isOverride;

          return (
            <div 
              key={field.id} 
              className="p-3 border border-border rounded-xl bg-card hover:border-primary/40 transition-colors relative group space-y-2"
            >
            <div className="grid grid-cols-12 gap-3 items-start">
              {/* Medicine */}
              <div className="col-span-4">
                <SearchableSelect 
                  value={rowItem.medicineId}
                  onChange={(val) => {
                    setValue(`items.${index}.medicineId`, val, { shouldValidate: true, shouldDirty: true });
                    resolvePriceForRow(index, val, true);
                  }}
                  options={medicineOptions}
                  placeholder="Select Medicine..."
                  searchPlaceholder="Type keyword (e.g. Paracetamol, 500mg)..."
                  error={errors.items?.[index]?.medicineId?.message as string}
                />
              </div>

              {/* Unit Cost (Auto-filled or Controlled Override) */}
              <div className="col-span-2 space-y-1">
                <TextInput 
                  type="number" 
                  step="0.01" 
                  min="0"
                  inputMode="decimal"
                  placeholder="0.00"
                  disabled={!isOverride && isApprovedAuto}
                  readOnly={!isOverride}
                  value={rowItem.unitCost ?? ''}
                  onChange={(e) => setValue(`items.${index}.unitCost`, e.target.value, { shouldValidate: true, shouldDirty: true })}
                  error={errors.items?.[index]?.unitCost?.message as string} 
                />
              </div>

              {/* Quantity */}
              <div className="col-span-1">
                <TextInput 
                  type="number" 
                  min="1"
                  inputMode="numeric"
                  placeholder="1"
                  value={items?.[index]?.quantityReceived ?? ''}
                  onChange={(e) => setValue(`items.${index}.quantityReceived`, e.target.value, { shouldValidate: true, shouldDirty: true })}
                  error={errors.items?.[index]?.quantityReceived?.message as string} 
                />
              </div>

              {/* Batch No. */}
              <div className="col-span-2">
                <TextInput 
                  placeholder={needsBatch ? "e.g. B-9021" : "N/A"} 
                  value={items?.[index]?.batchNumber ?? ''}
                  onChange={(e) => setValue(`items.${index}.batchNumber`, e.target.value, { shouldValidate: true, shouldDirty: true })}
                  required={needsBatch} 
                  disabled={!needsBatch} 
                />
              </div>

              {/* Expiry Date */}
              <div className="col-span-2">
                <DatePickerField 
                  value={items?.[index]?.expiryDate ? String(items[index].expiryDate).slice(0, 10) : ''} 
                  onChange={(val) => setValue(`items.${index}.expiryDate`, val, { shouldValidate: true, shouldDirty: true })} 
                  disabled={!needsExpiry} 
                  required={needsExpiry}
                  mode="expiry"
                  placeholder={needsExpiry ? "Select Expiry..." : "N/A"}
                  error={errors.items?.[index]?.expiryDate?.message as string}
                />
              </div>

              {/* Actions & Subtotal */}
              <div className="col-span-1 flex flex-col items-end justify-center pt-2 gap-1">
                <button 
                  type="button" 
                  onClick={() => remove(index)} 
                  className="p-1.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-lg transition-colors"
                  title="Remove Item"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                {rowSubtotal > 0 && (
                  <span className="text-[11px] font-medium text-muted-foreground truncate max-w-full">
                    ₱{rowSubtotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                )}
              </div>
            </div>

            {/* Automated Procurement Price Status & Controlled Override Bar */}
            {currentMedId && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/50 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  {resolvingRow[index] ? (
                    <span className="text-muted-foreground font-medium">Checking approved procurement price...</span>
                  ) : isApprovedAuto ? (
                    <>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#00C99A]/15 text-[#009973] dark:text-[#00C99A] border border-[#00C99A]/30 font-bold text-[11px]">
                        <CheckCircle2 className="w-3 h-3" /> Auto-filled • Approved Procurement
                      </span>
                      {rowItem.priceEffectiveFrom && (
                        <span className="text-[11px] text-muted-foreground font-mono">
                          Eff: {rowItem.priceEffectiveFrom}
                        </span>
                      )}
                      {rowItem.priceProcurementRef && (
                        <span className="text-[11px] text-muted-foreground font-mono">
                          • Ref: {rowItem.priceProcurementRef}
                        </span>
                      )}
                    </>
                  ) : isOverride ? (
                    <>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F5A623]/15 text-amber-700 dark:text-[#F5A623] border border-[#F5A623]/30 font-bold text-[11px]">
                        <Tag className="w-3 h-3" /> Manual Price Override
                        {rowItem.originalUnitCost ? ` (Approved: ₱${Number(rowItem.originalUnitCost).toFixed(2)})` : ''}
                      </span>
                      <input
                        type="text"
                        placeholder="Mandatory Override Reason (e.g. Emergency bidding revision) *"
                        value={rowItem.priceOverrideReason || ''}
                        onChange={(e) => setValue(`items.${index}.priceOverrideReason`, e.target.value, { shouldValidate: true, shouldDirty: true })}
                        className="h-7 px-2.5 rounded-lg border border-amber-500/40 bg-background text-xs text-foreground min-w-[260px]"
                      />
                      {errors.items?.[index]?.priceOverrideReason?.message && (
                        <span className="text-[11px] font-semibold text-destructive">
                          {errors.items[index].priceOverrideReason.message}
                        </span>
                      )}
                    </>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-[#F5A623] border border-amber-500/30 font-semibold text-[11px]">
                      <AlertTriangle className="w-3 h-3 shrink-0" />
                      {rowItem.priceState === 'PENDING_APPROVAL'
                        ? 'Procurement price is pending Administrator approval.'
                        : rowItem.priceState === 'EXPIRED'
                          ? 'Previous procurement price expired for this delivery date.'
                          : 'No approved procurement price is available for this medicine and unit.'}
                    </span>
                  )}
                </div>

                {!isOverride ? (
                  <button
                    type="button"
                    onClick={() => {
                      setValue(`items.${index}.isPriceOverride`, true, { shouldValidate: true, shouldDirty: true });
                    }}
                    className="px-2.5 py-1 rounded-lg border border-border hover:bg-muted text-[11px] font-bold text-primary transition-colors cursor-pointer"
                  >
                    Override Unit Cost
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => resolvePriceForRow(index, String(currentMedId), true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border hover:bg-muted text-[11px] font-semibold text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" /> Reset to Auto Price
                  </button>
                )}
              </div>
            )}
            </div>
          );
        })}
      </div>

      {/* Mobile & Tablet Card Layout (Visible on < xl screens) */}
      <div className="block xl:hidden space-y-4">
        {fields.map((field, index) => {
          const currentMedId = items?.[index]?.medicineId;
          const medInfo = getMedicineInfo(currentMedId);
          const needsBatch = medInfo?.trackBatchNumbers;
          const needsExpiry = medInfo?.trackExpirationDates;
          const rowQty = Number(items?.[index]?.quantityReceived) || 0;
          const rowCost = Number(items?.[index]?.unitCost) || 0;
          const rowSubtotal = rowQty * rowCost;

          return (
            <div 
              key={field.id} 
              className="p-4 sm:p-5 border border-border rounded-xl bg-card/90 shadow-sm space-y-3.5 relative"
            >
              {/* Card Header */}
              <div className="flex items-center justify-between pb-2 border-b border-border/60">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-primary/10 text-primary font-bold text-xs">
                    Item #{index + 1}
                  </span>
                  {medInfo && (
                    <span className="text-xs text-muted-foreground font-medium hidden sm:inline truncate max-w-[200px]">
                      {medInfo.productName}
                    </span>
                  )}
                </div>
                
                <div className="flex items-center gap-2">
                  {rowSubtotal > 0 && (
                    <span className="text-xs font-semibold text-primary px-2 py-0.5 rounded-md bg-primary/5">
                      ₱{rowSubtotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  )}
                  <button 
                    type="button" 
                    onClick={() => remove(index)} 
                    className="inline-flex items-center gap-1 p-1.5 sm:px-2.5 sm:py-1 rounded-lg text-destructive hover:bg-destructive/10 text-xs font-medium transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span className="hidden sm:inline">Remove</span>
                  </button>
                </div>
              </div>

              {/* Medicine Select */}
              <div>
                <SearchableSelect 
                  label="Medicine *" 
                  value={items?.[index]?.medicineId}
                  onChange={(val) => {
                    setValue(`items.${index}.medicineId`, val, { shouldValidate: true, shouldDirty: true });
                    resolvePriceForRow(index, val, true);
                  }}
                  options={medicineOptions}
                  placeholder="Select Medicine..."
                  searchPlaceholder="Type keyword (e.g. Paracetamol, 500mg)..."
                  error={errors.items?.[index]?.medicineId?.message as string}
                />
              </div>

              {/* Automated Procurement Price Status Card (Mobile) */}
              {currentMedId && (
                <div className="p-2.5 rounded-xl border border-border/70 bg-muted/20 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    {resolvingRow[index] ? (
                      <span className="text-muted-foreground">Resolving approved price...</span>
                    ) : items?.[index]?.priceSource === 'APPROVED_PROCUREMENT' && !items?.[index]?.isPriceOverride ? (
                      <span className="inline-flex items-center gap-1 text-[#009973] dark:text-[#00C99A] font-bold">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        Auto: ₱{Number(items?.[index]?.unitCost || 0).toFixed(2)}
                      </span>
                    ) : items?.[index]?.isPriceOverride ? (
                      <span className="inline-flex items-center gap-1 text-amber-700 dark:text-[#F5A623] font-bold">
                        <Tag className="w-3.5 h-3.5 shrink-0" /> Manual Override
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-amber-700 dark:text-[#F5A623] font-semibold">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> No approved price
                      </span>
                    )}

                    {!items?.[index]?.isPriceOverride ? (
                      <button
                        type="button"
                        onClick={() => setValue(`items.${index}.isPriceOverride`, true, { shouldValidate: true, shouldDirty: true })}
                        className="px-2.5 py-1 rounded-lg bg-primary/10 text-primary font-bold text-[11px]"
                      >
                        Override
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => resolvePriceForRow(index, String(currentMedId), true)}
                        className="px-2.5 py-1 rounded-lg border border-border text-muted-foreground font-semibold text-[11px]"
                      >
                        Reset Auto
                      </button>
                    )}
                  </div>

                  {items?.[index]?.isPriceOverride && (
                    <div>
                      <input
                        type="text"
                        placeholder="Mandatory Override Reason *"
                        value={items?.[index]?.priceOverrideReason || ''}
                        onChange={(e) => setValue(`items.${index}.priceOverrideReason`, e.target.value, { shouldValidate: true, shouldDirty: true })}
                        className="w-full h-9 px-2.5 rounded-lg border border-amber-500/40 bg-background text-xs text-foreground"
                      />
                      {errors.items?.[index]?.priceOverrideReason?.message && (
                        <p className="text-[11px] font-medium text-destructive mt-1">
                          {errors.items[index].priceOverrideReason.message}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Cost & Quantity Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <TextInput 
                  label={items?.[index]?.isPriceOverride ? "Override Unit Cost (₱) *" : "Approved Unit Cost (₱)"} 
                  type="number" 
                  step="0.01" 
                  min="0"
                  inputMode="decimal"
                  placeholder="0.00"
                  disabled={!items?.[index]?.isPriceOverride && items?.[index]?.priceSource === 'APPROVED_PROCUREMENT'}
                  readOnly={!items?.[index]?.isPriceOverride}
                  value={items?.[index]?.unitCost ?? ''}
                  onChange={(e) => setValue(`items.${index}.unitCost`, e.target.value, { shouldValidate: true, shouldDirty: true })}
                  error={errors.items?.[index]?.unitCost?.message as string} 
                />
                <TextInput 
                  label={medInfo?.unitName ? `Quantity (${medInfo.unitName}) *` : "Quantity Received *"} 
                  type="number" 
                  min="1"
                  inputMode="numeric"
                  placeholder="1"
                  value={items?.[index]?.quantityReceived ?? ''}
                  onChange={(e) => setValue(`items.${index}.quantityReceived`, e.target.value, { shouldValidate: true, shouldDirty: true })}
                  error={errors.items?.[index]?.quantityReceived?.message as string} 
                />
              </div>

              {/* Batch & Expiry Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <TextInput 
                  label={needsBatch ? "Batch / Lot No. *" : "Batch No. (N/A)"} 
                  placeholder={needsBatch ? "Enter batch number" : "Not tracked"} 
                  value={items?.[index]?.batchNumber ?? ''}
                  onChange={(e) => setValue(`items.${index}.batchNumber`, e.target.value, { shouldValidate: true, shouldDirty: true })}
                  required={needsBatch} 
                  disabled={!needsBatch} 
                />
                <DatePickerField 
                  label={needsExpiry ? "Expiration Date *" : "Expiry Date (N/A)"} 
                  value={items?.[index]?.expiryDate ? String(items[index].expiryDate).slice(0, 10) : ''} 
                  onChange={(val) => setValue(`items.${index}.expiryDate`, val, { shouldValidate: true, shouldDirty: true })} 
                  disabled={!needsExpiry} 
                  required={needsExpiry}
                  mode="expiry"
                  placeholder={needsExpiry ? "Select Expiry..." : "Not tracked"}
                  error={errors.items?.[index]?.expiryDate?.message as string}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Summary Footer */}
      {fields.length > 0 && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-4 bg-muted/40 border border-border rounded-xl mt-4">
          <div className="text-xs sm:text-sm text-muted-foreground text-center sm:text-left">
            <span>Total Units: <strong className="text-foreground">{totalUnits.toLocaleString()}</strong></span>
            <span className="mx-2">•</span>
            <span>Items: <strong className="text-foreground">{totalItemsCount}</strong></span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-xs sm:text-sm font-medium text-muted-foreground uppercase tracking-wider">Grand Total:</span>
            <span className="text-lg sm:text-xl font-extrabold text-primary">
              ₱{grandTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
        </div>
      )}

      {typeof errors.items?.message === 'string' && (
        <p className="text-xs sm:text-sm font-medium text-destructive mt-1">{errors.items.message}</p>
      )}
    </div>
  );
}


function DeliveryReceiptFormContent({ methods, suppliers }: { methods: any; suppliers: any[] }) {
  const { register, control, formState: { errors }, setValue, watch } = methods;
  const status = watch('status') || 'Draft';
  const deliveryDate = watch('deliveryDate');
  const supplierId = watch('supplierId');
  const items = useWatch({ control, name: 'items' }) || [];
  const [mobileStep, setMobileStep] = useState<'header' | 'items'>('header');
  const isAlreadyPosted = methods.formState?.defaultValues?.status === 'Received';

  // Auto-default deliveryDate and status when creating receipt
  useEffect(() => {
    if (!deliveryDate) {
      const today = new Date().toISOString().split('T')[0];
      setValue('deliveryDate', today, { shouldValidate: true, shouldDirty: true });
    }
    if (!watch('status')) {
      setValue('status', 'Draft', { shouldValidate: true, shouldDirty: true });
    }
  }, [deliveryDate, setValue, watch]);

  const supplierOptions = useMemo(
    () =>
      suppliers.map((s: any) => ({
        value: String(s.id),
        label: s.supplierName,
        subtitle: s.contactPerson ? `Contact: ${s.contactPerson}` : undefined,
      })),
    [suppliers]
  );

  const hasHeaderErrors = Boolean(errors.supplierId || errors.deliveryDate || errors.status);
  const hasItemErrors = Boolean(errors.items);

  return (
    <div className="space-y-3.5 sm:space-y-5">
      {/* Compact Status Banner */}
      {status === 'Received' ? (
        <div className="px-3 py-2 sm:p-3.5 bg-[#00C99A]/10 border border-[#00C99A]/30 rounded-xl text-[#00C99A] text-xs font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>
            <strong>Received (Post to Inventory):</strong> Stock will be posted to Warehouse batches &amp; FEFO inventory.
          </span>
        </div>
      ) : (
        <div className="px-3 py-2 sm:p-3.5 bg-[#F5A623]/10 border border-[#F5A623]/30 rounded-xl text-amber-700 dark:text-amber-300 text-[11px] sm:text-xs font-medium flex items-start gap-2">
          <Clock className="w-4 h-4 shrink-0 mt-0.5 text-[#F5A623]" />
          <span>
            <strong>Draft Mode:</strong> Saved for inspection only. Switch status to <strong>Received</strong> to add stock to inventory.
          </span>
        </div>
      )}

      {/* Mobile 2-Step Switcher (< md) */}
      <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-secondary/70 dark:bg-[#0D1B30] border border-border md:hidden">
        <button
          type="button"
          onClick={() => setMobileStep('header')}
          className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            mobileStep === 'header'
              ? 'bg-[#0878FF] text-white shadow-xs'
              : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          <span>1. Receipt Info</span>
          {hasHeaderErrors && <span className="w-2 h-2 rounded-full bg-[#F04452]" />}
        </button>
        <button
          type="button"
          onClick={() => setMobileStep('items')}
          className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            mobileStep === 'items'
              ? 'bg-[#0878FF] text-white shadow-xs'
              : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          <span>2. Items ({items.length})</span>
          {hasItemErrors && <span className="w-2 h-2 rounded-full bg-[#F04452]" />}
        </button>
      </div>

      {/* Step 1: Header Receipt Information (Always visible on md+, toggled on mobile) */}
      <div className={`bg-card/50 border border-border rounded-xl p-3.5 sm:p-5 space-y-3.5 ${mobileStep === 'header' ? 'block' : 'hidden md:block'}`}>
        <div className="border-b border-border/60 pb-2 hidden sm:block">
          <h3 className="text-sm sm:text-base font-semibold text-foreground flex items-center gap-2">
            <FileText className="w-4 h-4 text-primary" />
            Receipt Information
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Header details and delivery metadata from the supplier.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
          {/* Supplier (Custom SearchableSelect replacing native select) */}
          <div className="sm:col-span-2 lg:col-span-1">
            <SearchableSelect
              label="Supplier"
              required
              value={supplierId ? String(supplierId) : ''}
              onChange={(val) => setValue('supplierId', val, { shouldValidate: true, shouldDirty: true })}
              options={supplierOptions}
              placeholder="Select Supplier..."
              searchPlaceholder="Search accredited supplier..."
              error={errors.supplierId?.message as string}
              disabled={isAlreadyPosted}
            />
          </div>

          {/* Delivery Date */}
          <div>
            <DatePickerField
              label="Delivery Date"
              required
              value={deliveryDate ? String(deliveryDate).slice(0, 10) : ''}
              onChange={(val) => setValue('deliveryDate', val, { shouldValidate: true, shouldDirty: true })}
              error={errors.deliveryDate?.message as string}
              disabled={isAlreadyPosted}
              mode="delivery"
              placeholder="Select delivery date..."
            />
          </div>

          {/* Document Status (1-Tap Segmented Toggle replacing broken blank select) */}
          <div>
            <label className="text-xs sm:text-sm font-medium leading-none text-foreground block mb-1.5">
              Document Status <span className="text-destructive">*</span>
            </label>
            <input type="hidden" {...register('status')} />
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-secondary/70 dark:bg-[#0D1B30] border border-border min-h-[42px]">
              <button
                type="button"
                disabled={isAlreadyPosted}
                onClick={() => setValue('status', 'Draft', { shouldValidate: true, shouldDirty: true })}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  status !== 'Received'
                    ? 'bg-[#F5A623]/20 text-[#F5A623] border border-[#F5A623]/40 shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground border border-transparent'
                }`}
              >
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span>Draft</span>
              </button>
              <button
                type="button"
                disabled={isAlreadyPosted}
                onClick={() => setValue('status', 'Received', { shouldValidate: true, shouldDirty: true })}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  status === 'Received'
                    ? 'bg-[#00C99A]/20 text-[#00C99A] border border-[#00C99A]/40 shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground border border-transparent'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>Received</span>
              </button>
            </div>
          </div>

          {/* Supplier DR No. & Control / Ref No. Side-by-Side on Mobile */}
          <div className="grid grid-cols-2 gap-2.5 sm:contents">
            <div>
              <TextInput
                label="Supplier DR No."
                placeholder="e.g. 09015"
                {...register('invoiceNumber')}
                error={errors.invoiceNumber?.message as string}
                disabled={isAlreadyPosted}
              />
            </div>

            <div>
              <TextInput
                label="Control / Ref No."
                placeholder="e.g. B2601-025"
                {...register('purchaseOrderNumber')}
                error={errors.purchaseOrderNumber?.message as string}
                disabled={isAlreadyPosted}
              />
            </div>
          </div>

          {/* Remarks */}
          <div className="sm:col-span-2 lg:col-span-1">
            <TextInput
              label="Remarks / Notes"
              placeholder="Optional delivery notes..."
              {...register('remarks')}
              error={errors.remarks?.message as string}
              disabled={isAlreadyPosted}
            />
          </div>
        </div>

        {/* Mobile Step 1 -> Step 2 CTA */}
        <div className="pt-1 md:hidden">
          <button
            type="button"
            onClick={() => setMobileStep('items')}
            className="w-full py-2.5 px-4 rounded-xl bg-[#0878FF]/15 hover:bg-[#0878FF]/25 border border-[#0878FF]/35 text-[#0878FF] dark:text-[#16B8FF] text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <span>Next: Add Received Items ({items.length})</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Step 2: Line Items Form (Always visible on md+, toggled on mobile) */}
      <div className={`${mobileStep === 'items' ? 'block' : 'hidden md:block'}`}>
        <div className="mb-3 md:hidden">
          <button
            type="button"
            onClick={() => setMobileStep('header')}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0878FF] dark:text-[#16B8FF] hover:underline cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Receipt Info</span>
          </button>
        </div>

        {!(isAlreadyPosted) ? (
          <LineItemsForm
            control={control}
            register={register}
            errors={errors}
            setValue={setValue}
            supplierId={supplierId}
            deliveryDate={deliveryDate}
            procurementReference={watch('purchaseOrderNumber')}
          />
        ) : (
          <div className="p-6 border border-border rounded-xl bg-muted/20 text-center text-muted-foreground text-sm">
            Line items are locked because this delivery receipt has already been posted to inventory.
          </div>
        )}
      </div>
    </div>
  );
}

export function DeliveryReceipts() {
  const { data: suppliers = [] } = useQuery({
    queryKey: ['warehouse-suppliers'],
    queryFn: () => fetch(`${API_URL}/api/warehouse/suppliers`).then(res => res.json())
  });

  const config: EntityConfig<DeliveryReceiptFormData> = {
    entityName: 'Delivery Receipt',
    entityNamePlural: 'Delivery Receipts',
    apiEndpoint: '/api/warehouse/delivery-receipts',
    icon: Truck,
    columns,
    schema: DeliveryReceiptSchema,
    formMaxWidth: '5xl',
    
    permissions: {
      canCreate: true,
      canEdit: true,
      canDelete: true,
      canViewDetails: true,
    },

    renderForm: (methods) => (
      <DeliveryReceiptFormContent methods={methods} suppliers={suppliers} />
    ),

    renderMobileCard: (entity: any, actions) => {
      const isReceived = entity.status === 'Received';
      return (
        <div
          onClick={actions.onView}
          className="p-4 rounded-2xl border border-border/70 bg-card shadow-xs space-y-3 active:bg-muted/30 transition-colors cursor-pointer"
        >
          <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-border/60">
            <div>
              <span className="text-xs font-mono font-bold text-primary block">
                {entity.referenceNumber || 'DR-DRAFT'}
              </span>
              <h3 className="text-sm font-bold text-foreground mt-0.5">
                {entity.supplierName || 'Supplier'}
              </h3>
            </div>
            <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
              isReceived
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                : 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
            }`}>
              {entity.status || 'Draft'}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 text-xs bg-muted/30 p-2.5 rounded-xl border border-border/40">
            <div>
              <span className="text-[10px] uppercase text-muted-foreground font-semibold block">Delivery Date</span>
              <span className="font-semibold text-foreground">
                {entity.deliveryDate ? new Date(entity.deliveryDate).toLocaleDateString() : '-'}
              </span>
            </div>
            <div>
              <span className="text-[10px] uppercase text-muted-foreground font-semibold block">Line Items</span>
              <span className="font-bold text-foreground">{entity.itemCount || entity.items?.length || 0} items</span>
            </div>
            <div className="text-right">
              <span className="text-[10px] uppercase text-muted-foreground font-semibold block">Grand Total</span>
              <span className="font-bold text-primary">
                {typeof entity.grandTotal === 'string' && entity.grandTotal.startsWith('₱')
                  ? entity.grandTotal
                  : `₱${Number(entity.grandTotal || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}`}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={actions.onView}
              className="px-3 py-2 min-h-[38px] rounded-xl border border-border bg-background hover:bg-muted text-xs font-semibold text-foreground transition-colors"
            >
              View Receipt
            </button>
            {!isReceived && (
              <button
                type="button"
                onClick={actions.onEdit}
                className="px-3 py-2 min-h-[38px] rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 transition-opacity"
              >
                Edit / Post
              </button>
            )}
          </div>
        </div>
      );
    },

    renderDetails: (entity: any) => {
      return (
        <div className="space-y-6 mt-2">
          <div className="grid grid-cols-2 gap-3.5 p-4 bg-muted/40 rounded-xl border border-border">
            <div><p className="text-muted-foreground text-xs">DR Number</p><p className="font-bold font-mono text-foreground text-base">{entity.referenceNumber}</p></div>
            <div><p className="text-muted-foreground text-xs">Status</p><p className="font-bold text-foreground">{entity.status}</p></div>
            <div className="col-span-2 sm:col-span-1"><p className="text-muted-foreground text-xs">Supplier</p><p className="font-semibold text-foreground">{entity.supplierName}</p></div>
            <div><p className="text-muted-foreground text-xs">Delivery Date</p><p className="font-medium text-foreground">{entity.deliveryDate ? new Date(entity.deliveryDate).toLocaleDateString() : '-'}</p></div>
            <div><p className="text-muted-foreground text-xs">Supplier DR No.</p><p className="font-medium font-mono text-foreground">{entity.invoiceNumber || '-'}</p></div>
            <div><p className="text-muted-foreground text-xs">Control / Ref No.</p><p className="font-medium font-mono text-foreground">{entity.purchaseOrderNumber || '-'}</p></div>
          </div>

          {/* Mobile Line Items Cards */}
          <div className="sm:hidden space-y-2.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Received Batches ({entity.items?.length || 0})
            </h4>
            {entity.items?.map((item: any, idx: number) => (
              <div key={idx} className="p-3.5 rounded-xl border border-border bg-background space-y-2 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-bold text-sm text-foreground">{item.medicineName}</span>
                  <span className="font-bold text-primary">
                    ₱{((item.quantityReceived || 0) * (item.unitCost || 0)).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 pt-1 text-muted-foreground">
                  <div>
                    <span className="text-[10px] uppercase block">Batch</span>
                    <span className="font-mono text-foreground font-medium">{item.batchNumber || '-'}</span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase block">Expiry</span>
                    <span className="text-foreground font-medium">
                      {item.expiryDate && item.expiryDate !== '2099-12-31' ? new Date(item.expiryDate).toLocaleDateString() : '-'}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] uppercase block">Qty × Cost</span>
                    <span className="text-foreground font-semibold">
                      {item.quantityReceived} × ₱{Number(item.unitCost || 0).toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop/Tablet Table */}
          <div className="hidden sm:block border rounded-xl overflow-hidden">
            <table className="w-full text-sm text-left">
              <thead className="bg-muted text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5">Medicine</th>
                  <th className="px-4 py-2.5">Batch/Expiry</th>
                  <th className="px-4 py-2.5 text-right">Qty</th>
                  <th className="px-4 py-2.5 text-right">Unit Cost</th>
                  <th className="px-4 py-2.5 text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {entity.items?.map((item: any, idx: number) => (
                  <tr key={idx} className="border-t border-border">
                    <td className="px-4 py-3 font-medium">
                      <div>{item.medicineName}</div>
                      {item.priceSource === 'APPROVED_PROCUREMENT' && (
                        <span className="inline-block mt-0.5 text-[10px] font-semibold text-[#009973] dark:text-[#00C99A]">Approved Procurement</span>
                      )}
                      {item.priceSource === 'MANUAL_OVERRIDE' && (
                        <span className="inline-block mt-0.5 text-[10px] font-semibold text-amber-600 dark:text-[#F5A623]">
                          Override{item.priceOverrideReason ? `: ${item.priceOverrideReason}` : ''}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground text-xs">
                      {item.batchNumber !== 'N/A' && item.batchNumber ? `B: ${item.batchNumber}` : ''}
                      <br/>
                      {item.expiryDate !== '2099-12-31' && item.expiryDate ? `E: ${new Date(item.expiryDate).toLocaleDateString()}` : ''}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold">{item.quantityReceived}</td>
                    <td className="px-4 py-3 text-right">₱{Number(item.unitCost).toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                    <td className="px-4 py-3 text-right font-bold">₱{(item.quantityReceived * item.unitCost).toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          
          <div className="flex justify-end p-4 bg-muted/30 rounded-xl border border-border/60">
             <div className="text-lg sm:text-xl font-extrabold text-primary">
               Total: ₱{(entity.items?.reduce((sum: number, item: any) => sum + ((item.quantityReceived || 0) * (item.unitCost || 0)), 0) || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
             </div>
          </div>
        </div>
      );
    }
  };

  return <EntityPage<DeliveryReceiptFormData> config={config} />;
}
