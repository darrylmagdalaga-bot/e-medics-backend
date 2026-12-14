import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X, FileText, SlidersHorizontal } from 'lucide-react';
import { Button } from '../ui/button';

export interface RisPrintItem {
  date?: string;
  unitName?: string;
  description: string;
  quantityRequested: number | string;
  stockAvailable?: boolean | null;
  quantityIssued?: number | string | null;
  remarks?: string;
}

export interface RisPrintData {
  risNumber?: string;
  office?: string;
  requestDate?: string;
  priority?: string;
  purpose?: string;
  requestedByName?: string;
  requestedByDesignation?: string;
  requestedDate?: string;
  approvedByName?: string;
  approvedByDesignation?: string;
  approvedDate?: string;
  issuedByName?: string;
  issuedByDesignation?: string;
  issuedDate?: string;
  receivedByName?: string;
  receivedByDesignation?: string;
  receivedDate?: string;
  items: RisPrintItem[];
}

interface RequisitionIssueSlipModalProps {
  isOpen: boolean;
  onClose: () => void;
  data: RisPrintData | null;
  isLoading?: boolean;
}

function formatShortDate(val?: string | null): string {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleDateString('en-US', {
    month: '2-digit',
    day: '2-digit',
    year: 'numeric',
  });
}

export function RequisitionIssueSlipModal({
  isOpen,
  onClose,
  data,
  isLoading = false,
}: RequisitionIssueSlipModalProps) {
  const [blankIssueMode, setBlankIssueMode] = useState(false);
  const [showSignatoryEditor, setShowSignatoryEditor] = useState(false);

  const [risNoOverride, setRisNoOverride] = useState('');
  const [officeOverride, setOfficeOverride] = useState('');
  const [reqBy, setReqBy] = useState('');
  const [reqDesig, setReqDesig] = useState('');
  const [appBy, setAppBy] = useState('');
  const [appDesig, setAppDesig] = useState('');
  const [issBy, setIssBy] = useState('');
  const [issDesig, setIssDesig] = useState('');
  const [recBy, setRecBy] = useState('');
  const [recDesig, setRecDesig] = useState('');

  useEffect(() => {
    if (!data) return;
    setRisNoOverride(data.risNumber || '');
    setOfficeOverride(data.office || 'City Health Pharmacy');
    setReqBy(data.requestedByName || '');
    setReqDesig(data.requestedByDesignation || '');
    setAppBy(data.approvedByName || '');
    setAppDesig(data.approvedByDesignation || '');
    setIssBy(data.issuedByName || '');
    setIssDesig(data.issuedByDesignation || '');
    setRecBy(data.receivedByName || '');
    setRecDesig(data.receivedByDesignation || '');
  }, [data, isOpen]);

  if (!isOpen || typeof document === 'undefined') return null;

  const items = data?.items || [];
  const totalRows = Math.max(22, items.length);
  const formattedReqDate = formatShortDate(data?.requestDate || data?.requestedDate || new Date().toISOString());

  const handlePrint = () => {
    window.print();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center p-2 sm:p-4 bg-black/70 backdrop-blur-sm overflow-y-auto print:static print:inset-auto print:p-0 print:bg-white print:overflow-visible"
      role="dialog"
      aria-modal="true"
      aria-label="Requisition and Issue Slip Print Preview"
    >
      <div className="w-full max-w-4xl bg-card border border-border rounded-2xl shadow-2xl overflow-hidden flex flex-col my-auto max-h-[95dvh] print:max-h-none print:border-none print:shadow-none print:rounded-none print:w-full print:max-w-none print:bg-white">
        {/* Toolbar (hidden when printing) */}
        <div className="p-3.5 sm:p-4 border-b border-border bg-muted/40 flex flex-col gap-3 print:hidden shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-primary/15 text-primary flex items-center justify-center shrink-0">
                <FileText className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-black text-foreground truncate">
                  Requisition and Issue Slip — Print Preview
                </h3>
                <p className="text-[11px] text-muted-foreground truncate">
                  {risNoOverride || 'Draft Requisition'} • City Health Department Hard Copy Format
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setBlankIssueMode((v) => !v)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                  blankIssueMode
                    ? 'bg-primary/15 text-primary border-primary/35'
                    : 'bg-background text-muted-foreground border-border hover:text-foreground'
                }`}
                title="Leave Stock Available & Issue columns blank for manual checking on paper"
              >
                {blankIssueMode ? 'Blank Stock/Issue: ON' : 'Auto-fill Stock/Issue'}
              </button>

              <button
                type="button"
                onClick={() => setShowSignatoryEditor((v) => !v)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  showSignatoryEditor
                    ? 'bg-primary/15 text-primary border-primary/35'
                    : 'bg-background text-muted-foreground border-border hover:text-foreground'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Signatories</span>
              </button>

              <Button
                type="button"
                onClick={handlePrint}
                disabled={isLoading}
                size="sm"
                className="bg-primary hover:bg-primary/90 text-primary-foreground font-bold text-xs h-9 px-3.5 rounded-xl shadow-sm flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Hard Copy</span>
              </Button>

              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
                aria-label="Close print preview"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {showSignatoryEditor && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-3 rounded-xl bg-background border border-border text-xs">
              <div>
                <label className="text-[10px] font-bold uppercase text-muted-foreground block mb-1">RIS NO.</label>
                <input
                  type="text"
                  value={risNoOverride}
                  onChange={(e) => setRisNoOverride(e.target.value)}
                  placeholder="Optional RIS #"
                  className="w-full h-8 px-2.5 rounded-lg border border-input bg-background text-foreground text-xs"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-muted-foreground block mb-1">Office / Facility</label>
                <input
                  type="text"
                  value={officeOverride}
                  onChange={(e) => setOfficeOverride(e.target.value)}
                  className="w-full h-8 px-2.5 rounded-lg border border-input bg-background text-foreground text-xs"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-muted-foreground block mb-1">Requested By</label>
                <input
                  type="text"
                  value={reqBy}
                  onChange={(e) => setReqBy(e.target.value)}
                  placeholder="Printed Name"
                  className="w-full h-8 px-2.5 rounded-lg border border-input bg-background text-foreground text-xs"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-muted-foreground block mb-1">Req. Designation</label>
                <input
                  type="text"
                  value={reqDesig}
                  onChange={(e) => setReqDesig(e.target.value)}
                  placeholder="e.g. Pharmacist"
                  className="w-full h-8 px-2.5 rounded-lg border border-input bg-background text-foreground text-xs"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-muted-foreground block mb-1">Approved By</label>
                <input
                  type="text"
                  value={appBy}
                  onChange={(e) => setAppBy(e.target.value)}
                  placeholder="Printed Name"
                  className="w-full h-8 px-2.5 rounded-lg border border-input bg-background text-foreground text-xs"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-muted-foreground block mb-1">Issued By</label>
                <input
                  type="text"
                  value={issBy}
                  onChange={(e) => setIssBy(e.target.value)}
                  placeholder="Printed Name"
                  className="w-full h-8 px-2.5 rounded-lg border border-input bg-background text-foreground text-xs"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-muted-foreground block mb-1">Received By</label>
                <input
                  type="text"
                  value={recBy}
                  onChange={(e) => setRecBy(e.target.value)}
                  placeholder="Printed Name"
                  className="w-full h-8 px-2.5 rounded-lg border border-input bg-background text-foreground text-xs"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-muted-foreground block mb-1">Rec. Designation</label>
                <input
                  type="text"
                  value={recDesig}
                  onChange={(e) => setRecDesig(e.target.value)}
                  placeholder="e.g. Receiving Officer"
                  className="w-full h-8 px-2.5 rounded-lg border border-input bg-background text-foreground text-xs"
                />
              </div>
            </div>
          )}
        </div>

        {/* Scrollable Sheet Preview */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-zinc-200/80 dark:bg-zinc-900 print:p-0 print:bg-white print:overflow-visible">
          {isLoading ? (
            <div className="py-16 text-center text-xs text-muted-foreground print:hidden">
              Loading Requisition and Issue Slip...
            </div>
          ) : (
            <div className="voucher-printable ris-sheet bg-white text-black mx-auto max-w-[790px] p-5 sm:p-7 shadow-lg print:shadow-none print:max-w-none print:w-full print:p-2 font-serif">
              {/* Official Dual-Logo Header matching CHD Hard Copy */}
              <div className="flex items-center justify-between gap-3 mb-2.5 px-2">
                <img
                  src="/catbalogan_logo.png"
                  alt="City of Catbalogan Official Seal"
                  className="w-16 h-16 sm:w-[70px] sm:h-[70px] object-contain shrink-0"
                />

                <div className="text-center flex-1 leading-tight">
                  <div className="text-xs sm:text-sm font-bold uppercase tracking-wide text-black">
                    CITY HEALTH DEPARTMENT
                  </div>
                  <div className="text-xs sm:text-sm font-bold uppercase tracking-wide text-black mt-0.5">
                    REQUISITION AND ISSUE SLIP
                  </div>
                </div>

                <img
                  src="/city_health_logo.png"
                  alt="City Health Office Catbalogan Logo"
                  className="w-16 h-16 sm:w-[70px] sm:h-[70px] object-contain shrink-0"
                />
              </div>

              {/* Exact 8-Column Grid Table matching Paper RIS Form */}
              <table className="w-full border-collapse border-[1.5px] border-black text-[11px] leading-tight text-black table-fixed">
                <colgroup>
                  <col style={{ width: '11%' }} />
                  <col style={{ width: '8%' }} />
                  <col style={{ width: '37%' }} />
                  <col style={{ width: '9%' }} />
                  <col style={{ width: '6%' }} />
                  <col style={{ width: '6%' }} />
                  <col style={{ width: '9%' }} />
                  <col style={{ width: '14%' }} />
                </colgroup>

                <thead>
                  {/* Top Metadata Rows: RIS NO & Office */}
                  <tr>
                    <td className="border border-black px-1.5 py-1 font-bold align-middle">
                      RIS NO:
                    </td>
                    <td colSpan={6} className="border border-black px-2 py-1 font-sans font-bold text-xs align-middle">
                      {risNoOverride || ''}
                    </td>
                    <td className="border border-black px-1.5 py-1 text-[10px] font-sans align-middle">
                      {data?.priority ? data.priority : ''}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-black px-1.5 py-1 font-bold align-middle">
                      Office:
                    </td>
                    <td colSpan={6} className="border border-black px-2 py-1 font-sans font-semibold text-xs align-middle">
                      {officeOverride}
                    </td>
                    <td className="border border-black px-1.5 py-1 align-middle">&nbsp;</td>
                  </tr>

                  {/* Main Grouped Column Headers */}
                  <tr className="text-center font-bold italic">
                    <th colSpan={4} className="border border-black py-1 px-1 text-xs">
                      Requisition
                    </th>
                    <th colSpan={2} className="border border-black py-1 px-1 text-xs">
                      Stock Available
                    </th>
                    <th colSpan={2} className="border border-black py-1 px-1 text-xs">
                      Issue
                    </th>
                  </tr>

                  {/* Sub-column Headers */}
                  <tr className="text-center font-normal">
                    <th className="border border-black py-1 px-1 font-semibold">DATE</th>
                    <th className="border border-black py-1 px-1 font-semibold">Unit</th>
                    <th className="border border-black py-1 px-1 font-semibold">Description</th>
                    <th className="border border-black py-1 px-1 font-semibold">Quantity</th>
                    <th className="border border-black py-1 px-1 font-semibold">Yes</th>
                    <th className="border border-black py-1 px-1 font-semibold">No</th>
                    <th className="border border-black py-1 px-1 font-semibold">Quantity</th>
                    <th className="border border-black py-1 px-1 font-semibold">Remarks</th>
                  </tr>
                </thead>

                <tbody>
                  {Array.from({ length: totalRows }).map((_, idx) => {
                    const item = items[idx];
                    const showAvail = Boolean(item && !blankIssueMode && item.stockAvailable !== undefined && item.stockAvailable !== null);
                    const hasIssuedQty = Boolean(
                      item &&
                        !blankIssueMode &&
                        item.quantityIssued !== undefined &&
                        item.quantityIssued !== null &&
                        item.quantityIssued !== '' &&
                        Number(item.quantityIssued) > 0
                    );

                    return (
                      <tr key={idx} className="h-[22px]">
                        <td className="border border-black px-1 py-0.5 text-center font-sans text-[10px] truncate">
                          {item ? (item.date ? formatShortDate(item.date) : idx === 0 ? formattedReqDate : '') : ''}
                        </td>
                        <td className="border border-black px-1 py-0.5 text-center font-sans text-[10px] truncate">
                          {item ? item.unitName || '' : ''}
                        </td>
                        <td className="border border-black px-1.5 py-0.5 font-sans font-medium text-[11px] truncate">
                          {item ? item.description : ''}
                        </td>
                        <td className="border border-black px-1 py-0.5 text-center font-sans font-semibold text-[11px]">
                          {item ? item.quantityRequested : ''}
                        </td>
                        <td className="border border-black px-1 py-0.5 text-center font-sans font-bold text-[11px]">
                          {showAvail && item?.stockAvailable === true ? '✓' : ''}
                        </td>
                        <td className="border border-black px-1 py-0.5 text-center font-sans font-bold text-[11px]">
                          {showAvail && item?.stockAvailable === false ? '✓' : ''}
                        </td>
                        <td className="border border-black px-1 py-0.5 text-center font-sans font-semibold text-[11px]">
                          {hasIssuedQty ? item?.quantityIssued : ''}
                        </td>
                        <td className="border border-black px-1 py-0.5 font-sans text-[10px] truncate">
                          {item && !blankIssueMode ? item.remarks || '' : ''}
                        </td>
                      </tr>
                    );
                  })}

                  {/* Purpose Row */}
                  <tr>
                    <td className="border border-black px-1.5 py-1 font-bold">
                      Purpose:
                    </td>
                    <td colSpan={7} className="border border-black px-2 py-1 font-sans font-bold uppercase text-[11px]">
                      {data?.purpose || 'CITY PHARMACY REPLENISHMENT'}
                    </td>
                  </tr>

                  {/* Signatory Header Row */}
                  <tr className="text-center font-normal">
                    <td className="border border-black px-1 py-1">&nbsp;</td>
                    <td colSpan={3} className="border border-black px-1 py-1 font-semibold">
                      Requested by:
                    </td>
                    <td colSpan={2} className="border border-black px-1 py-1 font-semibold">
                      Approved by:
                    </td>
                    <td className="border border-black px-1 py-1 font-semibold">
                      Issued By:
                    </td>
                    <td className="border border-black px-1 py-1 font-semibold">
                      Received by:
                    </td>
                  </tr>

                  {/* Signature */}
                  <tr className="h-[26px]">
                    <td className="border border-black px-1.5 py-1 italic">Signature</td>
                    <td colSpan={3} className="border border-black px-2 py-1">&nbsp;</td>
                    <td colSpan={2} className="border border-black px-2 py-1">&nbsp;</td>
                    <td className="border border-black px-2 py-1">&nbsp;</td>
                    <td className="border border-black px-2 py-1">&nbsp;</td>
                  </tr>

                  {/* Printed Name */}
                  <tr className="h-[24px]">
                    <td className="border border-black px-1.5 py-1 italic">Printed Name</td>
                    <td colSpan={3} className="border border-black px-1.5 py-1 text-center font-sans font-bold text-[10px] uppercase">
                      {reqBy}
                    </td>
                    <td colSpan={2} className="border border-black px-1.5 py-1 text-center font-sans font-bold text-[10px] uppercase">
                      {appBy}
                    </td>
                    <td className="border border-black px-1.5 py-1 text-center font-sans font-bold text-[10px] uppercase">
                      {issBy}
                    </td>
                    <td className="border border-black px-1.5 py-1 text-center font-sans font-bold text-[10px] uppercase">
                      {recBy}
                    </td>
                  </tr>

                  {/* Designation */}
                  <tr className="h-[24px]">
                    <td className="border border-black px-1.5 py-1 italic">Designation</td>
                    <td colSpan={3} className="border border-black px-1.5 py-1 text-center font-sans text-[10px]">
                      {reqDesig}
                    </td>
                    <td colSpan={2} className="border border-black px-1.5 py-1 text-center font-sans text-[10px]">
                      {appDesig}
                    </td>
                    <td className="border border-black px-1.5 py-1 text-center font-sans text-[10px]">
                      {issDesig}
                    </td>
                    <td className="border border-black px-1.5 py-1 text-center font-sans text-[10px]">
                      {recDesig}
                    </td>
                  </tr>

                  {/* Date */}
                  <tr className="h-[24px]">
                    <td className="border border-black px-1.5 py-1 italic">Date</td>
                    <td colSpan={3} className="border border-black px-1.5 py-1 text-center font-sans text-[10px]">
                      {formatShortDate(data?.requestedDate || data?.requestDate)}
                    </td>
                    <td colSpan={2} className="border border-black px-1.5 py-1 text-center font-sans text-[10px]">
                      {formatShortDate(data?.approvedDate)}
                    </td>
                    <td className="border border-black px-1.5 py-1 text-center font-sans text-[10px]">
                      {formatShortDate(data?.issuedDate)}
                    </td>
                    <td className="border border-black px-1.5 py-1 text-center font-sans text-[10px]">
                      {formatShortDate(data?.receivedDate)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
