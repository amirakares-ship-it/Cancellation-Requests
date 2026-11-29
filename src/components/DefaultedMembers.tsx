import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  ShieldAlert, Upload, Download, Search, FilterX, Check, Loader2, AlertTriangle, FileSpreadsheet, ChevronRight, ChevronLeft, Pencil, Trash2, X
} from 'lucide-react';
import { formatDateCustom } from '../utils';
import TableScrollWrapper from './TableScrollWrapper';
import { ConfirmModal } from './ConfirmModal';

export interface DefaultRecord {
  id: string;
  companyName: string;
  loanUnderName: string;
  membershipNumber: string;
  clientNumber: string;
  nationalId: string;
  defaultAmount: number;
  status: 'Cancelled' | 'Retained' | 'Reactive' | 'Cheque Pending';
  statusDate: string;
  reactive: boolean;
  requestDate: string;
  subscriptionDate: string;
  durationDays: number | null;
  /** Cancelled / Cheque Pending record that a later reactivated record of the same member already cleared */
  clearedByLater?: boolean;
}

/** Status cell: "Cheque Pending" is shown as a sent-to-finance message with the cheque stage under it. */
export function DefaultStatusCell({ status }: { status: DefaultRecord['status'] }) {
  if (status === 'Cheque Pending') {
    return (
      <div className="leading-snug">
        <span className="block font-black text-amber-800">تم الارسال الى الادارة المالية</span>
        <span className="block text-[10px] font-bold text-slate-500">الشيك تحت الاصدار</span>
      </div>
    );
  }
  const map: Record<string, string> = {
    Cancelled: 'bg-rose-50 text-rose-700 border-rose-200',
    Retained: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Reactive: 'bg-sky-50 text-sky-700 border-sky-200',
  };
  return <span className={`px-2 py-0.5 rounded-md border text-[11px] font-black ${map[status] || 'bg-slate-100 text-slate-600 border-slate-200'}`}>{status}</span>;
}

const durationText = (days: number | null) => {
  if (days === null || days === undefined) return null;
  const years = Math.floor(days / 365);
  const months = Math.floor((days % 365) / 30);
  const parts = [] as string[];
  if (years) parts.push(`${years} سنة`);
  if (months) parts.push(`${months} شهر`);
  return { days, label: parts.join(' و ') };
};

const PAGE_SIZE = 50;

interface Props {
  user: any;
  authToken: string;
}

export default function DefaultedMembers({ user, authToken }: Props) {
  const isAdmin = user?.role === 'admin';
  const [rows, setRows] = useState<DefaultRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [uploading, setUploading] = useState(false);
  const [skipped, setSkipped] = useState<{ rowNumber: number; reason: string; raw: any }[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  // filters
  const [fMembership, setFMembership] = useState('');
  const [fNationalId, setFNationalId] = useState('');
  const [fClient, setFClient] = useState('');
  const [fStatus, setFStatus] = useState('');
  const [fReactive, setFReactive] = useState('');
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<string[]>([]);
  const [editing, setEditing] = useState<DefaultRecord | null>(null);
  const [deleteIds, setDeleteIds] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);

  const headers = { Authorization: `Bearer ${authToken}`, 'Content-Type': 'application/json' };

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/defaults', { headers });
      const data = await res.json();
      if (res.ok) setRows(data.defaults || []);
      else setError(data.error || 'تعذر تحميل صفحة التعثر');
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, []);

  const filtered = useMemo(() => {
    const norm = (v: any) => String(v ?? '').trim().toLowerCase();
    return rows.filter((r) => {
      if (fMembership && !norm(r.membershipNumber).includes(norm(fMembership))) return false;
      if (fNationalId && !norm(r.nationalId).includes(norm(fNationalId))) return false;
      if (fClient && !norm(r.clientNumber).includes(norm(fClient))) return false;
      if (fStatus && r.status !== fStatus) return false;
      if (fReactive === 'yes' && !r.reactive) return false;
      if (fReactive === 'no' && r.reactive) return false;
      return true;
    });
  }, [rows, fMembership, fNationalId, fClient, fStatus, fReactive]);

  useEffect(() => { setPage(0); }, [fMembership, fNationalId, fClient, fStatus, fReactive]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const visible = filtered.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE);
  const anyFilter = !!(fMembership || fNationalId || fClient || fStatus || fReactive);
  const clearFilters = () => { setFMembership(''); setFNationalId(''); setFClient(''); setFStatus(''); setFReactive(''); };

  // ---------- Excel template / upload ----------
  // Column names of the real sheet. Any other column in the uploaded file is ignored.
  const TEMPLATE_HEADERS = ['No', 'Company', 'Client name', 'Membership_ID', 'Customer ID', 'National ID', 'Amount', 'Status', 'Cancellation Date', 'Reactive', 'Request Date', 'Acceptance Date'];

  // Normalized names we recognise (English sheet names + the Arabic page names), used to find the header row
  const normHeader = (h: any) =>
    String(h ?? '').toLowerCase().replace(/[\u064B-\u065F\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[^a-z0-9\u0621-\u064A]/g, '');
  const KNOWN_HEADERS = new Set([
    'company', 'clientname', 'membershipid', 'customerid', 'nationalid', 'amount', 'status', 'cancellationdate', 'reactive', 'requestdate', 'acceptancedate',
    'اسمالشركه', 'القرضباسم', 'رقمالعضويه', 'رقمالعميل', 'الرقمالقومي', 'مبلغالتعثر', 'الحاله', 'تاريخالحاله', 'اعادهتفعيل', 'تاريخالطلب', 'تاريخالاشتراك',
  ]);
  const headerScore = (row: any[]) => row.filter((c) => KNOWN_HEADERS.has(normHeader(c))).length;

  const downloadTemplate = () => {
    const ws = XLSX.utils.aoa_to_sheet([
      TEMPLATE_HEADERS,
      [1, 'اسم الشركة', 'اسم صاحب القرض', '10500', '123456', '29001011234567', 25000, 'Cancelled', '2026-01-15', '', '2026-01-20', '2025-03-01'],
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'تعثر');
    XLSX.writeFile(wb, 'نموذج_رفع_التعثر.xlsx');
  };

  const downloadSkipped = (list: typeof skipped) => {
    const data = list.map((s) => ({ 'رقم الصف في الشيت': s.rowNumber, 'سبب عدم الرفع': s.reason, ...s.raw }));
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'غير مرفوع');
    XLSX.writeFile(wb, `تعثر_صفوف_لم_ترفع_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(''); setMessage(''); setSkipped([]);
    setUploading(true);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(new Uint8Array(buf), { type: 'array' });
      const ws = wb.Sheets[wb.SheetNames[0]];
      // Find the header row (first row that has the most recognised column names), skip repeated header rows under it,
      // and keep only the recognised columns' values by name; every other column in the file is simply not used.
      const matrix = XLSX.utils.sheet_to_json<any[]>(ws, { header: 1, defval: '' });
      let h = 0, best = -1;
      matrix.slice(0, 10).forEach((r, i) => { const sc = headerScore(r); if (sc > best) { best = sc; h = i; } });
      let start = h + 1;
      while (start < matrix.length && headerScore(matrix[start]) >= 3) start++;
      const headerRow = (matrix[h] || []).map((c) => String(c ?? '').trim());
      const json = matrix.slice(start).map((r, i) => {
        const obj: any = { __excelRow: start + i + 1 };
        headerRow.forEach((name, ci) => { if (name && !(name in obj)) obj[name] = r[ci] ?? ''; });
        return obj;
      }).filter((o) => Object.entries(o).some(([k, v]) => k !== '__excelRow' && String(v).trim() !== ''));
      if (!json.length) {
        setError('ملف الإكسل لا يحتوي على بيانات');
        return;
      }
      const res = await fetch('/api/defaults/import', { method: 'POST', headers, body: JSON.stringify({ rows: json }) });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'فشل رفع الشيت');
        return;
      }
      setRows(data.defaults || []);
      setSkipped(data.skipped || []);
      setMessage(`تم رفع ${data.importedCount} سجل بنجاح${data.skippedCount ? ` — لم يتم رفع ${data.skippedCount} صف (راجعيهم أدناه)` : ''}`);
      if (data.skippedCount) downloadSkipped(data.skipped);
    } catch (err: any) {
      setError(`فشل قراءة الشيت: ${err.message}`);
    } finally {
      setUploading(false);
    }
  };

  // ---------- Reactive (admin) ----------
  const setReactive = async (ids: string[], reactive: boolean) => {
    if (!ids.length) return;
    try {
      const res = await fetch('/api/defaults/reactive', { method: 'PATCH', headers, body: JSON.stringify({ ids, reactive }) });
      const data = await res.json();
      if (res.ok) {
        setRows(data.defaults || []);
        setSelected([]);
      } else setError(data.error || 'تعذر تعديل إعادة التفعيل');
    } catch (e: any) { setError(e.message); }
  };

  const doDelete = async () => {
    if (!deleteIds?.length) return;
    setBusy(true);
    try {
      const res = await fetch('/api/defaults/delete', { method: 'POST', headers, body: JSON.stringify({ ids: deleteIds }) });
      const data = await res.json();
      if (res.ok) {
        setRows(data.defaults || []);
        setSelected((p) => p.filter((id) => !deleteIds.includes(id)));
        setMessage(`تم حذف ${data.removed} سجل`);
        setError('');
      } else setError(data.error || 'تعذر الحذف');
    } catch (e: any) { setError(e.message); }
    finally { setBusy(false); setDeleteIds(null); }
  };

  const saveEdit = async (rec: DefaultRecord) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/defaults/${rec.id}`, { method: 'PUT', headers, body: JSON.stringify(rec) });
      const data = await res.json();
      if (res.ok) {
        setRows(data.defaults || []);
        setEditing(null);
        setMessage('تم حفظ التعديل');
        setError('');
      } else return data.error || 'تعذر حفظ التعديل';
    } catch (e: any) { return e.message as string; }
    finally { setBusy(false); }
    return '';
  };

  const toggleSelect = (id: string) => setSelected((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const allVisibleSelected = visible.length > 0 && visible.every((r) => selected.includes(r.id));
  const inputCls = 'w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-amber-400/40';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="text-right">
          <h2 className="text-xl font-black text-slate-900 flex items-center gap-2 justify-end">
            تعثر (Default) <ShieldAlert className="w-5 h-5 text-rose-500" />
          </h2>
          <p className="text-xs text-slate-500 mt-1">الأعضاء المتعثرين المسجلين بالمنظومة — {rows.length} سجل</p>
        </div>
        {isAdmin && (
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={downloadTemplate}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer">
              <Download className="w-3.5 h-3.5" /> نموذج Excel
            </button>
            <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-neutral-900 text-amber-400 text-xs font-black hover:bg-neutral-800 disabled:opacity-50 cursor-pointer">
              {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />} رفع شيت Excel
            </button>
            <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={handleFile} />
          </div>
        )}
      </div>

      {message && <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold text-right">{message}</div>}
      {error && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold text-right">{error}</div>}

      {skipped.length > 0 && (
        <div className="bg-amber-50 border-2 border-amber-300 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <button type="button" onClick={() => downloadSkipped(skipped)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500 text-white text-xs font-black hover:bg-amber-600 cursor-pointer">
              <FileSpreadsheet className="w-3.5 h-3.5" /> تحميل الصفوف دي Excel
            </button>
            <div className="flex items-center gap-2 text-amber-900 font-black text-sm">
              <AlertTriangle className="w-4 h-4" /> {skipped.length} صف لم يتم رفعه
            </div>
          </div>
          <div className="max-h-56 overflow-y-auto bg-white rounded-xl border border-amber-200 divide-y divide-slate-100">
            {skipped.map((s) => (
              <div key={s.rowNumber} className="px-3 py-2 text-[11px] flex items-start justify-between gap-3">
                <span className="text-slate-600 text-right">{s.reason}</span>
                <span className="font-mono font-bold text-slate-800 shrink-0">صف {s.rowNumber}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {[
            { label: 'رقم العضوية', v: fMembership, set: setFMembership },
            { label: 'الرقم القومى', v: fNationalId, set: setFNationalId },
            { label: 'رقم العميل', v: fClient, set: setFClient },
          ].map((f) => (
            <div key={f.label}>
              <label className="block text-[10px] font-black text-slate-500 mb-1 text-right">{f.label}</label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                <input className={`${inputCls} pr-9`} value={f.v} onChange={(e) => f.set(e.target.value)} placeholder="بحث..." />
              </div>
            </div>
          ))}
          <div>
            <label className="block text-[10px] font-black text-slate-500 mb-1 text-right">الحالة</label>
            <select className={inputCls} value={fStatus} onChange={(e) => setFStatus(e.target.value)}>
              <option value="">الكل</option>
              <option value="Cancelled">Cancelled</option>
              <option value="Retained">Retained</option>
              <option value="Reactive">Reactive</option>
              <option value="Cheque Pending">تم الارسال الى الادارة المالية (الشيك تحت الاصدار)</option>
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-black text-slate-500 mb-1 text-right">اعادة تفعيل</label>
            <select className={inputCls} value={fReactive} onChange={(e) => setFReactive(e.target.value)}>
              <option value="">الكل</option>
              <option value="yes">تم اعادة التفعيل</option>
              <option value="no">لم يتم اعادة التفعيل</option>
            </select>
          </div>
        </div>
        {anyFilter && (
          <button type="button" onClick={clearFilters}
            className="mt-3 flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-[11px] font-bold text-slate-600 hover:bg-slate-50 cursor-pointer">
            <FilterX className="w-3.5 h-3.5" /> مسح الفلاتر
          </button>
        )}
      </div>

      {isAdmin && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-bold text-slate-500">{selected.length} محدد</span>
          <button type="button" disabled={!selected.length} onClick={() => setReactive(selected, true)}
            className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-black hover:bg-emerald-700 disabled:opacity-40 cursor-pointer">تم اعادة التفعيل للمحدد</button>
          <button type="button" disabled={!selected.length} onClick={() => setReactive(selected, false)}
            className="px-3 py-1.5 rounded-xl border border-slate-300 text-slate-700 font-bold hover:bg-slate-50 disabled:opacity-40 cursor-pointer">إلغاء اعادة التفعيل للمحدد</button>
          <button type="button" disabled={!selected.length} onClick={() => setDeleteIds(selected)}
            className="px-3 py-1.5 rounded-xl bg-rose-600 text-white font-black hover:bg-rose-700 disabled:opacity-40 cursor-pointer flex items-center gap-1"><Trash2 className="w-3.5 h-3.5" /> حذف المحدد</button>
          {filtered.length > 0 && (
            <button type="button" onClick={() => setSelected(filtered.map((r) => r.id))}
              className="px-3 py-1.5 rounded-xl border border-slate-300 text-slate-700 font-bold hover:bg-slate-50 cursor-pointer">تحديد كل النتائج ({filtered.length})</button>
          )}
          {selected.length > 0 && (
            <button type="button" onClick={() => setSelected([])} className="text-rose-600 font-bold hover:underline cursor-pointer">مسح التحديد</button>
          )}
        </div>
      )}

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-2xs overflow-hidden">
        <TableScrollWrapper>
          <table className="w-full text-xs text-right">
            <thead className="bg-slate-50 text-slate-500 font-black">
              <tr>
                {isAdmin && (
                  <th className="px-3 py-2.5 w-8">
                    <input type="checkbox" checked={allVisibleSelected}
                      onChange={(e) => setSelected((p) => e.target.checked ? Array.from(new Set([...p, ...visible.map((r) => r.id)])) : p.filter((id) => !visible.some((r) => r.id === id)))}
                      className="accent-amber-500" />
                  </th>
                )}
                <th className="px-3 py-2.5">م</th>
                <th className="px-3 py-2.5">اسم الشركة</th>
                <th className="px-3 py-2.5">القرض بإسم</th>
                <th className="px-3 py-2.5">رقم العضوية</th>
                <th className="px-3 py-2.5">رقم العميل</th>
                <th className="px-3 py-2.5">الرقم القومى</th>
                <th className="px-3 py-2.5">مبلغ التعثر</th>
                <th className="px-3 py-2.5">الحالة</th>
                <th className="px-3 py-2.5">تاريخ الحالة</th>
                <th className="px-3 py-2.5 text-center">اعادة تفعيل</th>
                <th className="px-3 py-2.5">تاريخ الطلب</th>
                <th className="px-3 py-2.5">تاريخ الاشتراك</th>
                <th className="px-3 py-2.5">مدة الاشتراك</th>
                {isAdmin && <th className="px-3 py-2.5"></th>}
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr><td colSpan={15} className="px-3 py-10 text-center text-slate-400 font-bold">جاري التحميل...</td></tr>
              )}
              {!loading && visible.length === 0 && (
                <tr><td colSpan={15} className="px-3 py-10 text-center text-slate-400 font-bold">لا توجد سجلات</td></tr>
              )}
              {visible.map((r, i) => {
                const dur = durationText(r.durationDays);
                return (
                  <tr key={r.id} className="border-t border-slate-100 hover:bg-amber-50/40 align-top">
                    {isAdmin && (
                      <td className="px-3 py-2.5"><input type="checkbox" checked={selected.includes(r.id)} onChange={() => toggleSelect(r.id)} className="accent-amber-500" /></td>
                    )}
                    <td className="px-3 py-2.5 text-slate-400 font-mono">{page * PAGE_SIZE + i + 1}</td>
                    <td className="px-3 py-2.5 font-bold text-slate-800">{r.companyName || '—'}</td>
                    <td className="px-3 py-2.5">{r.loanUnderName || '—'}</td>
                    <td className="px-3 py-2.5 font-mono font-black">{r.membershipNumber}</td>
                    <td className="px-3 py-2.5 font-mono">{r.clientNumber || '—'}</td>
                    <td className="px-3 py-2.5 font-mono">{r.nationalId || '—'}</td>
                    <td className="px-3 py-2.5 font-mono font-black text-rose-700">{(r.defaultAmount || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })}</td>
                    <td className="px-3 py-2.5"><DefaultStatusCell status={r.status} /></td>
                    <td className="px-3 py-2.5 font-mono whitespace-nowrap">{r.statusDate ? formatDateCustom(r.statusDate) : '—'}</td>
                    <td className="px-3 py-2.5 text-center">
                      {isAdmin ? (
                        <button type="button" onClick={() => setReactive([r.id], !r.reactive)} title="اضغط لتغيير اعادة التفعيل"
                          className="flex flex-col items-center gap-1 mx-auto cursor-pointer">
                          <span className={`w-6 h-6 rounded-md border-2 flex items-center justify-center ${r.reactive ? 'bg-emerald-500 border-emerald-500 text-white' : 'border-slate-300 bg-white'}`}>
                            {r.reactive && <Check className="w-4 h-4 stroke-[3]" />}
                          </span>
                          {r.reactive && <span className="text-[10px] font-bold text-emerald-700 leading-tight">تم اعادة التفعيل من الشركة</span>}
                          {!r.reactive && r.clearedByLater && <span className="text-[10px] font-bold text-slate-400 leading-tight">تم اعادة التفعيل بسجل لاحق</span>}
                        </button>
                      ) : r.reactive ? (
                        <div className="flex flex-col items-center gap-1">
                          <span className="w-6 h-6 rounded-md bg-emerald-500 text-white flex items-center justify-center"><Check className="w-4 h-4 stroke-[3]" /></span>
                          <span className="text-[10px] font-bold text-emerald-700 leading-tight">تم اعادة التفعيل من الشركة</span>
                        </div>
                      ) : r.clearedByLater ? (
                        <span className="text-[10px] font-bold text-slate-400 leading-tight">تم اعادة التفعيل بسجل لاحق</span>
                      ) : <span className="text-slate-300">—</span>}
                    </td>
                    <td className="px-3 py-2.5 font-mono whitespace-nowrap">{r.requestDate ? formatDateCustom(r.requestDate) : '—'}</td>
                    <td className="px-3 py-2.5 font-mono whitespace-nowrap">{r.subscriptionDate ? formatDateCustom(r.subscriptionDate) : '—'}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      {dur ? (
                        <div className="leading-snug">
                          <span className="block font-black">{dur.days} يوم</span>
                          {dur.label && <span className="block text-[10px] text-slate-500">{dur.label}</span>}
                        </div>
                      ) : '—'}
                    </td>
                    {isAdmin && (
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <button type="button" title="تعديل" onClick={() => setEditing({ ...r })}
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-amber-600 hover:border-amber-300 hover:bg-amber-50 cursor-pointer"><Pencil className="w-3.5 h-3.5" /></button>
                          <button type="button" title="حذف" onClick={() => setDeleteIds([r.id])}
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-rose-600 hover:border-rose-300 hover:bg-rose-50 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableScrollWrapper>
        {pages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-slate-100 text-xs">
            <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 font-bold disabled:opacity-40 cursor-pointer"><ChevronRight className="w-3.5 h-3.5" /> السابق</button>
            <span className="font-bold text-slate-600">صفحة {page + 1} من {pages} — {filtered.length} سجل</span>
            <button type="button" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 font-bold disabled:opacity-40 cursor-pointer">التالي <ChevronLeft className="w-3.5 h-3.5" /></button>
          </div>
        )}
      </div>

      <ConfirmModal
        isOpen={!!deleteIds}
        title="حذف سجلات التعثر"
        message={`هل أنتِ متأكدة من حذف ${deleteIds?.length || 0} سجل من صفحة التعثر؟ لا يمكن التراجع عن الحذف.`}
        confirmText="حذف"
        type="danger"
        icon="trash"
        isLoading={busy}
        onConfirm={doDelete}
        onClose={() => setDeleteIds(null)}
      />
      {editing && <EditDefaultModal record={editing} busy={busy} onClose={() => setEditing(null)} onSave={saveEdit} />}
    </div>
  );
}

function EditDefaultModal({ record, busy, onClose, onSave }: {
  record: DefaultRecord; busy: boolean; onClose: () => void; onSave: (r: DefaultRecord) => Promise<string | void>;
}) {
  const [r, setR] = useState<DefaultRecord>({ ...record });
  const [err, setErr] = useState('');
  const set = (k: keyof DefaultRecord, v: any) => setR((p) => ({ ...p, [k]: v }));
  const field = 'w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-400/40';
  const lbl = 'block text-[10px] font-black text-slate-500 mb-1 text-right';
  const text = (label: string, k: keyof DefaultRecord, type = 'text') => (
    <div>
      <label className={lbl}>{label}</label>
      <input type={type} className={field} value={(r[k] as any) ?? ''} onChange={(e) => set(k, type === 'number' ? e.target.value : e.target.value)} />
    </div>
  );
  const submit = async () => {
    if (!String(r.membershipNumber || '').trim()) { setErr('رقم العضوية مطلوب'); return; }
    const msg = await onSave(r);
    if (msg) setErr(msg);
  };
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4" onClick={onClose} dir="rtl">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between p-4 border-b border-slate-100">
          <h3 className="text-sm font-black text-slate-900">تعديل سجل التعثر — {record.membershipNumber}</h3>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"><X className="w-4 h-4" /></button>
        </div>
        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {text('اسم الشركة', 'companyName')}
          {text('القرض بإسم', 'loanUnderName')}
          {text('رقم العضوية', 'membershipNumber')}
          {text('رقم العميل', 'clientNumber')}
          {text('الرقم القومى', 'nationalId')}
          {text('مبلغ التعثر', 'defaultAmount', 'number')}
          <div>
            <label className={lbl}>الحالة</label>
            <select className={field} value={r.status} onChange={(e) => set('status', e.target.value)}>
              <option value="Cancelled">Cancelled</option>
              <option value="Retained">Retained</option>
              <option value="Reactive">Reactive</option>
              <option value="Cheque Pending">Cheque Pending (تم الارسال الى الادارة المالية)</option>
            </select>
          </div>
          {text('تاريخ الحالة', 'statusDate', 'date')}
          {text('تاريخ الطلب', 'requestDate', 'date')}
          {text('تاريخ الاشتراك', 'subscriptionDate', 'date')}
          <label className="sm:col-span-2 flex items-center gap-2 text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 cursor-pointer select-none">
            <input type="checkbox" className="accent-emerald-600 w-4 h-4" checked={!!r.reactive} onChange={(e) => set('reactive', e.target.checked)} />
            اعادة تفعيل — تم اعادة التفعيل من الشركة
          </label>
        </div>
        {err && <div className="mx-4 mb-2 p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold text-right">{err}</div>}
        <div className="flex justify-end gap-2 p-4 border-t border-slate-100">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer">إلغاء</button>
          <button type="button" onClick={submit} disabled={busy}
            className="px-5 py-2 rounded-xl bg-neutral-900 text-amber-400 text-xs font-black hover:bg-neutral-800 disabled:opacity-50 cursor-pointer">{busy ? 'جاري الحفظ...' : 'حفظ التعديل'}</button>
        </div>
      </div>
    </div>
  );
}
