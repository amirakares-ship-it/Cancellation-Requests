import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Mail, Send, Paperclip, X, Pin, Pencil, Copy, Trash2, Plus, Search, Users, PenLine, RotateCcw,
  Inbox, FileText, CheckCircle2, XCircle, ChevronDown, FlaskConical, Save
} from 'lucide-react';
import { formatDateCustom } from '../utils';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
interface EmailTemplate {
  id: string;
  name: string;
  to: string;
  cc: string;
  subject: string;
  body: string;
  pinned?: boolean;
  defaultKey?: string;
}
interface EmailContact { id: string; name: string; emails: string }
interface EmailLog {
  id: string; sender: string; recipient: string; cc?: string; subject: string; body: string; sentAt: string;
  requestId?: number; type: string; deliveryStatus?: 'sent' | 'failed'; deliveryError?: string;
  attachments?: { fileName: string; size: number }[]; sentBy?: string; sentByName?: string;
}

interface EmailTemplatesProps {
  request?: any;       // request that was selected elsewhere (optional starting point)
  requests?: any[];    // all requests, for the picker on this page
  user: any;
  onSendSuccess: () => void;
}

// ---------------------------------------------------------------------------
// Variables that can be used inside templates, e.g. {اسم_العضو}
// ---------------------------------------------------------------------------
const money = (v: any) => (typeof v === 'number' ? v.toLocaleString('en-US') : (v === undefined || v === null || v === '' ? '0' : String(v)));

const VARIABLES: { key: string; label: string; get: (r: any) => string }[] = [
  { key: 'اسم_العضو', label: 'اسم العضو', get: (r) => r.memberName || '' },
  { key: 'رقم_العضوية', label: 'رقم العضوية', get: (r) => String(r.membershipNumber ?? '') },
  { key: 'الفرع', label: 'الفرع (النادي)', get: (r) => r.club || '' },
  { key: 'بريد_الفرع', label: 'بريد الفرع', get: (r) => `branch.${String(r.club || '').toLowerCase().replace(/\s+/g, '')}@wadidegla.com` },
  { key: 'رقم_الطلب', label: 'رقم الطلب / المذكرة', get: (r) => String(r.id ?? '') },
  { key: 'رقم_العميل', label: 'رقم العميل (External ID)', get: (r) => String(r.externalId ?? '') },
  { key: 'الرقم_القومي', label: 'الرقم القومي', get: (r) => String(r.nationalId ?? '') },
  { key: 'اسم_صاحب_القرض', label: 'القرض باسم', get: (r) => r.loanUnderName || 'غير محدد' },
  { key: 'طريقة_الدفع', label: 'طريقة الدفع', get: (r) => r.paymentMethod || '' },
  { key: 'مبلغ_الاسترداد', label: 'مبلغ الاسترداد', get: (r) => money(r.refundAmount) },
  { key: 'قيمة_التحويل', label: 'قيمة التحويل (التمويل)', get: (r) => money(r.transferValue) },
  { key: 'مديونية_الشركات', label: 'مديونية الشركات / البنك', get: (r) => money(r.debtABKCompanies) },
  { key: 'مبلغ_الخصم', label: 'مبلغ الخصم', get: (r) => money(r.discountAmount) },
  {
    key: 'نص_فرق_ABK', label: 'نص فرق ABK (تلقائي)',
    get: (r) => {
      const d = r.abkDebtDifference;
      if (typeof d !== 'number') return '';
      return d >= 0
        ? `يحق للعميل استرداد فائض تمويلي قدره (+${d.toLocaleString('en-US')} ج.م) مضاف للشيك البنكي المعتمد.`
        : `يتوجب على المشترك سداد مديونية فرق تمويلي مباشرة في البنك وقدرها (${Math.abs(d).toLocaleString('en-US')} ج.م) وإحضار إيصال السداد البنكي قبل تسليم شيك الإلغاء.`;
    },
  },
  { key: 'الحالة', label: 'حالة الطلب', get: (r) => r.status || '' },
  { key: 'تاريخ_الحالة', label: 'تاريخ الحالة', get: (r) => r.statusDate ? formatDateCustom(r.statusDate) : formatDateCustom(new Date().toISOString().split('T')[0]) },
  { key: 'رقم_اللجنة', label: 'رقم اللجنة', get: (r) => String(r.committeeNo ?? '') },
  { key: 'تاريخ_اليوم', label: 'تاريخ اليوم', get: () => formatDateCustom(new Date().toISOString().split('T')[0]) },
];

const TOKEN_RE = /\{([^{}\n]+)\}/g;

/** Replace {variables} with the request's values. Unknown / not-yet-resolvable ones are left as they are. */
const applyVars = (text: string, r: any | null): string =>
  (text || '').replace(TOKEN_RE, (m, k) => {
    const v = VARIABLES.find((x) => x.key === String(k).trim());
    if (!v || !r) return m;
    return v.get(r);
  });

const leftoverTokens = (text: string): string[] => Array.from(new Set(Array.from((text || '').matchAll(TOKEN_RE)).map((m) => m[0])));

const splitEmails = (value: string) => value.split(/[,;\n\r،؛]+/).map((v) => v.trim()).filter(Boolean);
const isValidEmail = (v: string) => /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/.test(v);
const formatSize = (bytes: number) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
const MAX_ATTACHMENTS = 10;
const MAX_TOTAL_BYTES = 20 * 1024 * 1024;
const DRAFT_KEY = 'email_center_draft_v1';

const fieldCls = 'w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-amber-400/40';
const labelCls = 'block text-[11px] font-bold text-slate-500 mb-1';

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------
export default function EmailTemplates({ request, requests = [], user, onSendSuccess }: EmailTemplatesProps) {
  const token = () => localStorage.getItem('wd_token') || '';
  const authHeaders = () => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` });

  const [tab, setTab] = useState<'compose' | 'sent'>('compose');
  const [templates, setTemplates] = useState<EmailTemplate[]>([]);
  const [signature, setSignature] = useState('');
  const [contacts, setContacts] = useState<EmailContact[]>([]);
  const [logs, setLogs] = useState<EmailLog[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // compose state
  const [selectedId, setSelectedId] = useState<string>('');
  const [req, setReq] = useState<any | null>(request || null);
  const [to, setTo] = useState('');
  const [cc, setCc] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [withSignature, setWithSignature] = useState(true);
  const [attachments, setAttachments] = useState<{ name: string; size: number; type: string; content: string }[]>([]);
  const [attachError, setAttachError] = useState('');
  const [dirty, setDirty] = useState(false);
  const [sending, setSending] = useState(false);
  const [draftBanner, setDraftBanner] = useState<any | null>(null);

  // dialogs
  const [editor, setEditor] = useState<EmailTemplate | null>(null);   // template editor (id '' = new)
  const [showSignature, setShowSignature] = useState(false);
  const [showContacts, setShowContacts] = useState(false);
  const [viewLog, setViewLog] = useState<EmailLog | null>(null);

  const flash = (type: 'ok' | 'err', text: string) => {
    setNotice({ type, text });
    window.setTimeout(() => setNotice((n) => (n && n.text === text ? null : n)), 6000);
  };

  // ---------- data ----------
  const loadCenter = async () => {
    try {
      const res = await fetch('/api/email-center', { headers: authHeaders() });
      const data = await res.json();
      if (res.ok) {
        setTemplates(data.templates || []);
        setSignature(data.signature ?? '');
        setContacts(data.contacts || []);
      } else flash('err', data.error || 'تعذر تحميل بيانات المراسلات');
    } catch (e: any) { flash('err', e.message); }
    finally { setLoadingData(false); }
  };
  const loadLogs = async () => {
    try {
      const res = await fetch('/api/emails', { headers: authHeaders() });
      const data = await res.json();
      if (res.ok) setLogs(data);
    } catch (e) { console.error(e); }
  };
  useEffect(() => {
    loadCenter();
    loadLogs();
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (raw) setDraftBanner(JSON.parse(raw));
    } catch { /* ignore */ }
    // eslint-disable-next-line
  }, []);

  const sortedTemplates = useMemo(
    () => templates.slice().sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned)),
    [templates]
  );
  const selected = templates.find((t) => t.id === selectedId) || null;

  // ---------- loading a template into the compose form ----------
  const loadTemplate = (t: EmailTemplate | null, r: any | null) => {
    if (!t) return;
    setSelectedId(t.id);
    setTo(applyVars(t.to, r));
    setCc(applyVars(t.cc, r));
    setSubject(applyVars(t.subject, r));
    setBody(applyVars(t.body, r));
    setDirty(false);
  };

  const confirmDiscard = () => !dirty || window.confirm('فيه تعديلات في الرسالة الحالية هتضيع لو غيّرتي القالب أو الطلب. تكمّلي؟');

  const chooseTemplate = (t: EmailTemplate) => {
    if (t.id !== selectedId && !confirmDiscard()) return;
    loadTemplate(t, req);
  };
  const chooseRequest = (r: any | null) => {
    if (!confirmDiscard()) return;
    setReq(r);
    if (selected) loadTemplate(selected, r);
  };

  // first template opens automatically once data is in
  useEffect(() => {
    if (!selectedId && !dirty && sortedTemplates.length > 0) loadTemplate(sortedTemplates[0], req);
    // eslint-disable-next-line
  }, [sortedTemplates.length]);

  // ---------- draft autosave ----------
  useEffect(() => {
    if (!dirty) return;
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify({ selectedId, requestId: req?.id ?? null, to, cc, subject, body, savedAt: Date.now() }));
      } catch { /* ignore */ }
    }, 600);
    return () => window.clearTimeout(timer);
  }, [dirty, selectedId, req, to, cc, subject, body]);

  const restoreDraft = () => {
    if (!draftBanner) return;
    setSelectedId(draftBanner.selectedId || '');
    setReq(draftBanner.requestId != null ? requests.find((r) => r.id === draftBanner.requestId) || null : null);
    setTo(draftBanner.to || ''); setCc(draftBanner.cc || '');
    setSubject(draftBanner.subject || ''); setBody(draftBanner.body || '');
    setDirty(true);
    setDraftBanner(null);
  };
  const dropDraft = () => { localStorage.removeItem(DRAFT_KEY); setDraftBanner(null); };

  // ---------- final message ----------
  const finalBody = useMemo(
    () => (withSignature && signature.trim() ? `${body.replace(/\s+$/, '')}\n\n${signature.trim()}` : body),
    [body, signature, withSignature]
  );
  const leftovers = useMemo(() => leftoverTokens(`${to}\n${cc}\n${subject}\n${body}`), [to, cc, subject, body]);

  // ---------- attachments ----------
  const readFileAsBase64 = (file: File) =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || '').replace(/^data:[^;]*;base64,/, ''));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });

  const handleAddAttachments = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked: File[] = Array.from((e.target.files || []) as FileList) as File[];
    e.target.value = '';
    if (!picked.length) return;
    setAttachError('');
    if (attachments.length + picked.length > MAX_ATTACHMENTS) { setAttachError(`الحد الأقصى ${MAX_ATTACHMENTS} مرفقات في الرسالة الواحدة.`); return; }
    const total = attachments.reduce((s, a) => s + a.size, 0) + picked.reduce((s, f) => s + f.size, 0);
    if (total > MAX_TOTAL_BYTES) { setAttachError(`إجمالي حجم المرفقات لازم يكون أقل من ${MAX_TOTAL_BYTES / 1048576} ميجا.`); return; }
    try {
      const added = await Promise.all(picked.map(async (f) => ({ name: f.name, size: f.size, type: f.type || 'application/octet-stream', content: await readFileAsBase64(f) })));
      setAttachments((p) => [...p, ...added]);
    } catch { setAttachError('تعذر قراءة أحد الملفات، جربي تاني.'); }
  };

  // ---------- contacts picker ----------
  const addContactTo = (field: 'to' | 'cc', contact: EmailContact) => {
    const current = splitEmails(field === 'to' ? to : cc);
    const merged = Array.from(new Set([...current, ...splitEmails(contact.emails)])).join(', ');
    if (field === 'to') setTo(merged); else setCc(merged);
    setDirty(true);
  };

  // ---------- send ----------
  const doSend = async (opts: { test?: boolean } = {}) => {
    let toAddr = to; let ccAddr = cc; let subj = subject;
    if (opts.test) {
      const saved = localStorage.getItem('email_test_addr') || '';
      const addr = window.prompt('اكتبي بريدك لإرسال نسخة تجريبية له:', saved);
      if (!addr) return;
      if (!isValidEmail(addr.trim())) { flash('err', 'عنوان البريد غير صحيح'); return; }
      localStorage.setItem('email_test_addr', addr.trim());
      toAddr = addr.trim(); ccAddr = ''; subj = `[تجربة] ${subject}`;
    }
    if (!toAddr.trim() || !subj.trim() || !body.trim()) { flash('err', 'يرجى تعبئة إلى والموضوع والمحتوى'); return; }
    const toList = splitEmails(toAddr); const ccList = splitEmails(ccAddr);
    const bad = [...toList, ...ccList].filter((a) => !isValidEmail(a));
    if (toList.length === 0 || bad.length) { flash('err', `عناوين بريد غير صحيحة: ${bad.join('، ') || 'مفيش عنوان في خانة إلى'}`); return; }
    if (!opts.test && leftovers.length > 0 &&
      !window.confirm(`لسه فيه متغيرات ما اتعوّضتش: ${leftovers.join(' ')}\nتبعتي الرسالة كده؟`)) return;

    setSending(true);
    try {
      const res = await fetch('/api/emails/send', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          requestId: req?.id,
          type: selected?.name || 'رسالة',
          templateId: selected?.id,
          plainText: true,
          recipient: toList.join(', '),
          cc: ccList.join(', '),
          subject: subj,
          body: finalBody,
          attachments: attachments.map((a) => ({ filename: a.name, contentType: a.type, content: a.content })),
        }),
      });
      const data = await res.json();
      if (res.ok) {
        flash('ok', opts.test ? 'تم إرسال النسخة التجريبية' : 'تم إرسال البريد بنجاح وتسجيله في الصادر');
        if (!opts.test) {
          setAttachments([]); setAttachError('');
          localStorage.removeItem(DRAFT_KEY); setDirty(false);
          onSendSuccess();
        }
      } else flash('err', data.error || 'فشل إرسال البريد');
      loadLogs();
    } catch (e: any) { flash('err', e.message); }
    finally { setSending(false); }
  };

  // ---------- template actions ----------
  const saveTemplate = async (t: EmailTemplate): Promise<string> => {
    const isNew = !t.id;
    const res = await fetch(isNew ? '/api/email-templates' : `/api/email-templates/${t.id}`, {
      method: isNew ? 'POST' : 'PUT', headers: authHeaders(), body: JSON.stringify(t),
    });
    const data = await res.json();
    if (!res.ok) return data.error || 'تعذر حفظ القالب';
    setTemplates(data.templates || []);
    flash('ok', isNew ? 'تم إضافة القالب' : 'تم حفظ التعديل');
    // refresh the compose form if the edited template is the open one
    const saved = data.template as EmailTemplate;
    if (saved && (isNew || saved.id === selectedId) && !dirty) loadTemplate(saved, req);
    return '';
  };
  const togglePin = async (t: EmailTemplate) => {
    const res = await fetch(`/api/email-templates/${t.id}`, { method: 'PUT', headers: authHeaders(), body: JSON.stringify({ pinned: !t.pinned }) });
    const data = await res.json();
    if (res.ok) setTemplates(data.templates || []); else flash('err', data.error || 'تعذر التثبيت');
  };
  const duplicateTemplate = async (t: EmailTemplate) => {
    const res = await fetch('/api/email-templates', { method: 'POST', headers: authHeaders(), body: JSON.stringify({ ...t, name: `${t.name} (نسخة)`, pinned: false }) });
    const data = await res.json();
    if (res.ok) { setTemplates(data.templates || []); flash('ok', 'تم نسخ القالب'); } else flash('err', data.error || 'تعذر النسخ');
  };
  const deleteTemplate = async (t: EmailTemplate) => {
    if (!window.confirm(`حذف قالب "${t.name}"؟ لا يمكن التراجع.`)) return;
    const res = await fetch(`/api/email-templates/${t.id}`, { method: 'DELETE', headers: authHeaders() });
    const data = await res.json();
    if (res.ok) {
      setTemplates(data.templates || []);
      if (t.id === selectedId) { setSelectedId(''); setTo(''); setCc(''); setSubject(''); setBody(''); setDirty(false); }
      flash('ok', 'تم حذف القالب');
    } else flash('err', data.error || 'تعذر الحذف');
  };
  const restoreOriginal = async (t: EmailTemplate): Promise<string> => {
    const res = await fetch(`/api/email-templates/${t.id}/restore`, { method: 'POST', headers: authHeaders() });
    const data = await res.json();
    if (!res.ok) return data.error || 'تعذر الاسترجاع';
    setTemplates(data.templates || []);
    setEditor(data.template);
    return '';
  };
  const restoreDefaults = async () => {
    const res = await fetch('/api/email-templates/restore-defaults', { method: 'POST', headers: authHeaders() });
    const data = await res.json();
    if (res.ok) { setTemplates(data.templates || []); flash('ok', data.added ? `تم استرجاع ${data.added} قالب أصلي` : 'كل القوالب الأصلية موجودة'); }
  };

  // ---------- request picker ----------
  const [reqQuery, setReqQuery] = useState('');
  const [reqOpen, setReqOpen] = useState(false);
  const reqMatches = useMemo(() => {
    const q = reqQuery.trim().toLowerCase();
    if (!q) return [];
    return requests
      .filter((r) => [r.membershipNumber, r.memberName, r.id, r.externalId, r.nationalId].some((v) => String(v ?? '').toLowerCase().includes(q)))
      .slice(0, 8);
  }, [reqQuery, requests]);

  // ---------- sent log ----------
  const [logQuery, setLogQuery] = useState('');
  const [logType, setLogType] = useState('');
  const [logStatus, setLogStatus] = useState('');
  const [logFrom, setLogFrom] = useState('');
  const [logTo, setLogTo] = useState('');
  const [logLimit, setLogLimit] = useState(30);
  const logTypes = useMemo(() => Array.from(new Set(logs.map((l) => l.type).filter(Boolean))), [logs]);
  const memberOf = (l: EmailLog) => requests.find((r) => r.id === l.requestId);
  const filteredLogs = useMemo(() => {
    const q = logQuery.trim().toLowerCase();
    return logs.filter((l) => {
      if (logType && l.type !== logType) return false;
      if (logStatus && (l.deliveryStatus || 'sent') !== logStatus) return false;
      const day = (l.sentAt || '').slice(0, 10);
      if (logFrom && day < logFrom) return false;
      if (logTo && day > logTo) return false;
      if (q) {
        const m = memberOf(l);
        const hay = [l.recipient, l.cc, l.subject, l.body, l.type, m?.memberName, m?.membershipNumber].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    // eslint-disable-next-line
  }, [logs, logQuery, logType, logStatus, logFrom, logTo, requests]);

  const reuseLog = (l: EmailLog) => {
    if (!confirmDiscard()) return;
    setSelectedId('');
    setReq(l.requestId != null ? requests.find((r) => r.id === l.requestId) || null : null);
    setTo(l.recipient || ''); setCc(l.cc || ''); setSubject(l.subject || ''); setBody(l.body || '');
    setDirty(true); setViewLog(null); setTab('compose');
  };

  // =========================================================================
  // Render
  // =========================================================================
  return (
    <div className="space-y-5 text-right" dir="rtl">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-slate-900 flex items-center gap-2"><Mail className="w-5 h-5 text-amber-500" /> مركز المراسلات</h2>
          <p className="text-[11px] text-slate-500 mt-0.5">أنشئي قوالب بريد بنصك وتوقيعك، واختاري الطلب وأرسلي.</p>
        </div>
        <div className="flex items-center gap-1 bg-slate-100 rounded-xl p-1">
          <button type="button" onClick={() => setTab('compose')}
            className={`px-4 py-1.5 rounded-lg text-xs font-black cursor-pointer ${tab === 'compose' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500'}`}>كتابة رسالة</button>
          <button type="button" onClick={() => { setTab('sent'); loadLogs(); }}
            className={`px-4 py-1.5 rounded-lg text-xs font-black cursor-pointer flex items-center gap-1.5 ${tab === 'sent' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500'}`}>
            <Inbox className="w-3.5 h-3.5" /> الصادر <span className="text-[10px] text-slate-400 font-bold">({logs.length})</span>
          </button>
        </div>
      </div>

      {notice && (
        <div className={`p-3 rounded-xl border text-xs font-bold ${notice.type === 'ok' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800'}`}>{notice.text}</div>
      )}

      {/* ===================== COMPOSE ===================== */}
      {tab === 'compose' && (
        <div className="grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-5 items-start">
          {/* Templates column */}
          <aside className="bg-white border border-slate-200 rounded-2xl p-3 space-y-3 shadow-2xs lg:sticky lg:top-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-slate-800">القوالب</span>
              <button type="button" onClick={() => setEditor({ id: '', name: '', to: '', cc: '', subject: '', body: '' })}
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-neutral-900 text-amber-400 text-[11px] font-black hover:bg-neutral-800 cursor-pointer">
                <Plus className="w-3 h-3" /> جديد
              </button>
            </div>

            <div className="space-y-1 max-h-[420px] overflow-y-auto pr-0.5">
              {loadingData && <p className="text-[11px] text-slate-400 text-center py-4">جاري التحميل...</p>}
              {!loadingData && sortedTemplates.length === 0 && (
                <p className="text-[11px] text-slate-400 text-center py-4 leading-relaxed">لا توجد قوالب. أضيفي قالب جديد أو استرجعي القوالب الأصلية.</p>
              )}
              {sortedTemplates.map((t) => {
                const active = t.id === selectedId;
                return (
                  <div key={t.id}
                    className={`group relative flex items-center rounded-lg border transition-colors ${active ? 'bg-amber-50 border-amber-300' : 'bg-white border-slate-200 hover:border-amber-200 hover:bg-slate-50'}`}>
                    <button type="button" onClick={() => chooseTemplate(t)} title={t.name}
                      className="flex-1 min-w-0 flex items-center gap-1.5 px-2.5 py-2 text-right cursor-pointer">
                      {t.pinned ? <Pin className="w-3 h-3 text-amber-500 fill-amber-400 shrink-0" /> : <FileText className="w-3 h-3 text-slate-300 shrink-0" />}
                      <span className={`truncate text-xs ${active ? 'font-black text-slate-900' : 'font-bold text-slate-700'}`}>{t.name}</span>
                    </button>
                    <span className="absolute left-1 top-1/2 -translate-y-1/2 hidden group-hover:flex focus-within:flex items-center bg-white/95 border border-slate-200 shadow-sm rounded-md px-0.5">
                      <button type="button" title={t.pinned ? 'إلغاء التثبيت' : 'تثبيت'} onClick={() => togglePin(t)} className="p-1 rounded hover:bg-slate-100 text-slate-500 cursor-pointer"><Pin className="w-3 h-3" /></button>
                      <button type="button" title="تعديل" onClick={() => setEditor({ ...t })} className="p-1 rounded hover:bg-slate-100 text-slate-500 cursor-pointer"><Pencil className="w-3 h-3" /></button>
                      <button type="button" title="نسخ" onClick={() => duplicateTemplate(t)} className="p-1 rounded hover:bg-slate-100 text-slate-500 cursor-pointer"><Copy className="w-3 h-3" /></button>
                      <button type="button" title="حذف" onClick={() => deleteTemplate(t)} className="p-1 rounded hover:bg-rose-50 text-slate-500 hover:text-rose-600 cursor-pointer"><Trash2 className="w-3 h-3" /></button>
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setShowSignature(true)}
                className="flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg border border-slate-200 text-[11px] font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"><PenLine className="w-3 h-3 text-amber-500" /> التوقيع</button>
              <button type="button" onClick={() => setShowContacts(true)}
                className="flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg border border-slate-200 text-[11px] font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"><Users className="w-3 h-3 text-amber-500" /> جهات الاتصال</button>
            </div>
            <button type="button" onClick={restoreDefaults} className="w-full text-[10px] font-bold text-slate-400 hover:text-amber-600 cursor-pointer">استرجاع القوالب الأصلية المحذوفة</button>
          </aside>

          {/* Compose column */}
          <section className="bg-white border border-slate-200 rounded-2xl p-4 space-y-4 shadow-2xs">
            {draftBanner && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-amber-900">فيه مسودة محفوظة من قبل ({new Date(draftBanner.savedAt).toLocaleString('ar-EG')})</span>
                <span className="flex gap-2">
                  <button type="button" onClick={restoreDraft} className="px-3 py-1 rounded-lg bg-amber-400 text-neutral-950 font-black cursor-pointer">استرجاعها</button>
                  <button type="button" onClick={dropDraft} className="px-3 py-1 rounded-lg border border-amber-300 text-amber-800 font-bold cursor-pointer">تجاهل</button>
                </span>
              </div>
            )}

            {/* Request picker */}
            <div>
              <label className={labelCls}>الطلب (بيملّا متغيرات القالب)</label>
              {req ? (
                <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-xs min-w-0">
                    <span className="font-black text-slate-900">{req.memberName}</span>
                    <span className="text-slate-500 mx-2 font-mono">{req.membershipNumber}</span>
                    <span className="text-slate-400">{req.club} • طلب #{req.id}</span>
                  </div>
                  <button type="button" onClick={() => chooseRequest(null)} className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer shrink-0">إزالة</button>
                </div>
              ) : (
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                  <input className={`${fieldCls} pr-9`} placeholder="ابحثي برقم العضوية أو الاسم أو رقم الطلب... (أو اتركيها فاضية لرسالة عامة)"
                    value={reqQuery} onChange={(e) => { setReqQuery(e.target.value); setReqOpen(true); }} onFocus={() => setReqOpen(true)} />
                  {reqOpen && reqMatches.length > 0 && (
                    <div className="absolute z-20 mt-1 w-full bg-white border border-slate-200 rounded-xl shadow-lg max-h-64 overflow-y-auto">
                      {reqMatches.map((r) => (
                        <button type="button" key={r.id} onClick={() => { chooseRequest(r); setReqQuery(''); setReqOpen(false); }}
                          className="w-full text-right px-3 py-2 text-xs hover:bg-amber-50 border-b border-slate-50 last:border-0 cursor-pointer">
                          <span className="font-black text-slate-900">{r.memberName}</span>
                          <span className="text-slate-500 mx-2 font-mono">{r.membershipNumber}</span>
                          <span className="text-slate-400">{r.club} • #{r.id}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* To / CC */}
            {[
              { id: 'to' as const, label: 'إلى', val: to, set: setTo },
              { id: 'cc' as const, label: 'CC (اختياري)', val: cc, set: setCc },
            ].map((f) => (
              <div key={f.id}>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-bold text-slate-500">{f.label} <span className="font-medium text-slate-400">— أكتر من إيميل بفاصلة</span></label>
                  {contacts.length > 0 && (
                    <select className="text-[11px] bg-white border border-slate-200 rounded-md px-1.5 py-0.5 text-slate-600 cursor-pointer" value=""
                      onChange={(e) => { const c = contacts.find((x) => x.id === e.target.value); if (c) addContactTo(f.id, c); }}>
                      <option value="">+ من جهات الاتصال</option>
                      {contacts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  )}
                </div>
                <input className={`${fieldCls} font-mono text-left`} dir="ltr" value={f.val} placeholder="a@wadidegla.com, b@wadidegla.com"
                  onChange={(e) => { f.set(e.target.value); setDirty(true); }} />
              </div>
            ))}

            <div>
              <label className={labelCls}>الموضوع</label>
              <input className={fieldCls} value={subject} onChange={(e) => { setSubject(e.target.value); setDirty(true); }} />
            </div>
            <div>
              <label className={labelCls}>المحتوى</label>
              <textarea rows={11} className={`${fieldCls} leading-relaxed`} value={body} onChange={(e) => { setBody(e.target.value); setDirty(true); }} />
            </div>

            {leftovers.length > 0 && (
              <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-900">
                {req ? 'متغيرات غير معروفة في النص:' : 'اختاري طلب لتتعوض المتغيرات:'} <span className="font-mono" dir="ltr">{leftovers.join('  ')}</span>
              </div>
            )}

            {/* Signature */}
            <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer select-none">
              <input type="checkbox" className="accent-amber-500" checked={withSignature} onChange={(e) => setWithSignature(e.target.checked)} />
              إضافة التوقيع في آخر الرسالة
              {!signature.trim() && <span className="text-[10px] font-medium text-slate-400">(التوقيع فاضي — اضبطيه من زر "التوقيع")</span>}
            </label>
            {withSignature && signature.trim() && (
              <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-[11px] text-slate-600 whitespace-pre-line leading-relaxed">{signature}</div>
            )}

            {/* Attachments */}
            <div className="space-y-2">
              <label className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-bold text-xs rounded-lg cursor-pointer">
                <Paperclip className="h-4 w-4 text-amber-500" /> إرفاق ملفات
                <input type="file" multiple onChange={handleAddAttachments} className="hidden" />
              </label>
              <span className="text-[10px] text-slate-400 mr-2">حتى {MAX_ATTACHMENTS} ملفات، لحد {MAX_TOTAL_BYTES / 1048576} ميجا</span>
              {attachError && <p className="text-[11px] font-bold text-rose-600">{attachError}</p>}
              {attachments.length > 0 && (
                <ul className="border border-slate-100 rounded-lg divide-y divide-slate-50 bg-white">
                  {attachments.map((a, i) => (
                    <li key={`${a.name}-${i}`} className="flex items-center justify-between gap-2 px-3 py-1.5 text-xs">
                      <span className="font-bold text-slate-700 truncate">{a.name}</span>
                      <span className="flex items-center gap-2 shrink-0">
                        <span className="text-slate-400 font-mono text-[10px]">{formatSize(a.size)}</span>
                        <button type="button" onClick={() => setAttachments((p) => p.filter((_, x) => x !== i))} className="p-0.5 text-rose-500 hover:bg-rose-50 rounded cursor-pointer"><X className="h-3.5 w-3.5" /></button>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button type="button" disabled={sending} onClick={() => doSend()}
                className="flex-1 min-w-[160px] py-2.5 bg-amber-400 hover:bg-amber-500 disabled:opacity-50 text-neutral-950 font-black text-xs rounded-lg flex items-center justify-center gap-2 cursor-pointer">
                <Send className="h-4 w-4" /> {sending ? 'جاري الإرسال...' : 'إرسال'}
              </button>
              <button type="button" disabled={sending} onClick={() => doSend({ test: true })} title="إرسال نسخة تجريبية لبريدك أنتِ"
                className="px-4 py-2.5 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs rounded-lg flex items-center gap-1.5 cursor-pointer">
                <FlaskConical className="h-4 w-4 text-amber-500" /> إرسال تجربة لنفسي
              </button>
            </div>
          </section>
        </div>
      )}

      {/* ===================== SENT ===================== */}
      {tab === 'sent' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="lg:col-span-2">
              <label className={labelCls}>بحث</label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                <input className={`${fieldCls} pr-9`} placeholder="مستلم، موضوع، نص، اسم عضو..." value={logQuery} onChange={(e) => { setLogQuery(e.target.value); setLogLimit(30); }} />
              </div>
            </div>
            <div>
              <label className={labelCls}>القالب</label>
              <select className={fieldCls} value={logType} onChange={(e) => setLogType(e.target.value)}>
                <option value="">الكل</option>
                {logTypes.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label className={labelCls}>الحالة</label>
              <select className={fieldCls} value={logStatus} onChange={(e) => setLogStatus(e.target.value)}>
                <option value="">الكل</option><option value="sent">تم الإرسال</option><option value="failed">فشل</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div><label className={labelCls}>من</label><input type="date" className={fieldCls} value={logFrom} onChange={(e) => setLogFrom(e.target.value)} /></div>
              <div><label className={labelCls}>إلى</label><input type="date" className={fieldCls} value={logTo} onChange={(e) => setLogTo(e.target.value)} /></div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xs overflow-hidden">
            {filteredLogs.length === 0 ? (
              <div className="text-center text-xs text-slate-400 py-14 font-bold">لا توجد رسائل مطابقة</div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {filteredLogs.slice(0, logLimit).map((l) => {
                  const m = memberOf(l);
                  const ok = (l.deliveryStatus || 'sent') === 'sent';
                  return (
                    <li key={l.id}>
                      <button type="button" onClick={() => setViewLog(l)} className="w-full text-right px-4 py-3 hover:bg-amber-50/50 flex items-start gap-3 cursor-pointer">
                        <span className="mt-0.5 shrink-0">{ok ? <CheckCircle2 className="w-4 h-4 text-emerald-500" /> : <XCircle className="w-4 h-4 text-rose-500" />}</span>
                        <span className="flex-1 min-w-0">
                          <span className="flex items-center justify-between gap-3">
                            <span className="text-xs font-black text-slate-900 truncate">{l.subject}</span>
                            <span className="text-[10px] font-mono text-slate-400 shrink-0">{new Date(l.sentAt).toLocaleString('ar-EG')}</span>
                          </span>
                          <span className="block text-[11px] text-slate-500 truncate mt-0.5" dir="ltr" style={{ textAlign: 'right' }}>إلى: {l.recipient}{l.cc ? `  |  CC: ${l.cc}` : ''}</span>
                          <span className="flex items-center gap-2 mt-1">
                            <span className="text-[10px] font-bold bg-amber-100 text-amber-800 rounded px-1.5 py-0.5">{l.type}</span>
                            {m && <span className="text-[10px] text-slate-500">{m.memberName} • {m.membershipNumber}</span>}
                            {Array.isArray(l.attachments) && l.attachments.length > 0 && <span className="text-[10px] text-slate-400 flex items-center gap-0.5"><Paperclip className="w-3 h-3" />{l.attachments.length}</span>}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            {filteredLogs.length > logLimit && (
              <button type="button" onClick={() => setLogLimit((n) => n + 30)} className="w-full py-3 text-xs font-bold text-amber-700 hover:bg-amber-50 border-t border-slate-100 flex items-center justify-center gap-1 cursor-pointer">
                عرض المزيد ({filteredLogs.length - logLimit}) <ChevronDown className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* ===================== DIALOGS ===================== */}
      {editor && (
        <TemplateEditor
          template={editor}
          sampleRequest={req}
          onClose={() => setEditor(null)}
          onSave={async (t) => { const err = await saveTemplate(t); if (!err) setEditor(null); return err; }}
          onRestore={editor.defaultKey ? () => restoreOriginal(editor) : undefined}
        />
      )}
      {showSignature && (
        <SignatureDialog
          value={signature}
          onClose={() => setShowSignature(false)}
          onSave={async (v) => {
            const res = await fetch('/api/email-signature', { method: 'PUT', headers: authHeaders(), body: JSON.stringify({ signature: v }) });
            const data = await res.json();
            if (!res.ok) return data.error || 'تعذر حفظ التوقيع';
            setSignature(data.signature ?? v); flash('ok', 'تم حفظ التوقيع'); setShowSignature(false); return '';
          }}
        />
      )}
      {showContacts && (
        <ContactsDialog
          contacts={contacts}
          onClose={() => setShowContacts(false)}
          onChange={setContacts}
          authHeaders={authHeaders}
        />
      )}
      {viewLog && <LogDialog log={viewLog} member={memberOf(viewLog)} onClose={() => setViewLog(null)} onReuse={() => reuseLog(viewLog)} />}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Dialog shell
// ---------------------------------------------------------------------------
function Modal({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4" onClick={onClose} dir="rtl">
      <div className={`bg-white rounded-2xl shadow-2xl w-full ${wide ? 'max-w-3xl' : 'max-w-xl'} max-h-[92vh] flex flex-col`} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100">
          <h3 className="text-sm font-black text-slate-900">{title}</h3>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"><X className="w-4 h-4" /></button>
        </div>
        <div className="overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Template editor (add / edit)
// ---------------------------------------------------------------------------
function TemplateEditor({ template, sampleRequest, onClose, onSave, onRestore }: {
  template: EmailTemplate; sampleRequest: any | null; onClose: () => void;
  onSave: (t: EmailTemplate) => Promise<string>; onRestore?: () => Promise<string>;
}) {
  const [t, setT] = useState<EmailTemplate>({ ...template });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(false);
  const focusRef = useRef<{ field: 'to' | 'cc' | 'subject' | 'body'; el: HTMLInputElement | HTMLTextAreaElement | null }>({ field: 'body', el: null });
  const set = (k: keyof EmailTemplate, v: any) => setT((p) => ({ ...p, [k]: v }));

  // keep the editor in sync when the template is reset to its original text
  useEffect(() => { setT({ ...template }); }, [template.id, template.body, template.subject, template.to, template.cc, template.name]);

  const insertVar = (key: string) => {
    const { field, el } = focusRef.current;
    const token = `{${key}}`;
    const cur = String(t[field] ?? '');
    const start = el?.selectionStart ?? cur.length;
    const end = el?.selectionEnd ?? cur.length;
    set(field, cur.slice(0, start) + token + cur.slice(end));
    window.setTimeout(() => { if (el) { el.focus(); const pos = start + token.length; el.setSelectionRange(pos, pos); } }, 0);
  };
  const track = (field: 'to' | 'cc' | 'subject' | 'body') => ({
    onFocus: (e: React.FocusEvent<any>) => { focusRef.current = { field, el: e.target }; },
  });

  const submit = async () => {
    if (!t.name.trim()) { setErr('اسم القالب مطلوب'); return; }
    setBusy(true); setErr('');
    const e = await onSave(t);
    setBusy(false);
    if (e) setErr(e);
  };

  return (
    <Modal title={template.id ? 'تعديل القالب' : 'قالب جديد'} onClose={onClose} wide>
      <div className="space-y-3">
        <div>
          <label className={labelCls}>اسم القالب</label>
          <input className={fieldCls} value={t.name} onChange={(e) => set('name', e.target.value)} placeholder="مثال: إشعار الفرع" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={labelCls}>إلى (To)</label>
            <input className={`${fieldCls} font-mono text-left`} dir="ltr" value={t.to} onChange={(e) => set('to', e.target.value)} {...track('to')} placeholder="a@x.com, {بريد_الفرع}" />
          </div>
          <div>
            <label className={labelCls}>CC</label>
            <input className={`${fieldCls} font-mono text-left`} dir="ltr" value={t.cc} onChange={(e) => set('cc', e.target.value)} {...track('cc')} />
          </div>
        </div>
        <div>
          <label className={labelCls}>الموضوع</label>
          <input className={fieldCls} value={t.subject} onChange={(e) => set('subject', e.target.value)} {...track('subject')} />
        </div>
        <div>
          <label className={labelCls}>المحتوى</label>
          <textarea rows={12} className={`${fieldCls} leading-relaxed`} value={t.body} onChange={(e) => set('body', e.target.value)} {...track('body')} />
        </div>

        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
          <p className="text-[11px] font-black text-slate-700 mb-2">متغيرات — اضغطي على المتغير لإدراجه في الخانة اللي كنتي واقفة فيها</p>
          <div className="flex flex-wrap gap-1.5">
            {VARIABLES.map((v) => (
              <button type="button" key={v.key} onClick={() => insertVar(v.key)} title={`{${v.key}}`}
                className="px-2 py-1 rounded-md bg-white border border-slate-200 hover:border-amber-300 hover:bg-amber-50 text-[10px] font-bold text-slate-700 cursor-pointer">{v.label}</button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer select-none">
            <input type="checkbox" className="accent-amber-500" checked={!!t.pinned} onChange={(e) => set('pinned', e.target.checked)} /> تثبيت في أول القايمة
          </label>
          <button type="button" onClick={() => setPreview(!preview)} className="text-[11px] font-bold text-amber-700 hover:underline cursor-pointer">
            {preview ? 'إخفاء المعاينة' : sampleRequest ? `معاينة بطلب ${sampleRequest.membershipNumber}` : 'معاينة'}
          </button>
        </div>

        {preview && (
          <div className="rounded-xl border border-slate-200 bg-white p-3 text-xs space-y-1.5">
            {!sampleRequest && <p className="text-[11px] text-amber-700 font-bold">اختاري طلب في صفحة الكتابة عشان المتغيرات تتعوض في المعاينة.</p>}
            <p><span className="font-black text-slate-500">إلى:</span> <span className="font-mono" dir="ltr">{applyVars(t.to, sampleRequest)}</span></p>
            <p><span className="font-black text-slate-500">الموضوع:</span> {applyVars(t.subject, sampleRequest)}</p>
            <pre className="whitespace-pre-wrap font-sans leading-relaxed text-slate-800 pt-1 border-t border-slate-100">{applyVars(t.body, sampleRequest)}</pre>
          </div>
        )}

        {err && <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">{err}</div>}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <div>
            {onRestore && (
              <button type="button" onClick={async () => { if (window.confirm('استرجاع النص الأصلي لهذا القالب؟ التعديلات الحالية هتضيع.')) { const e = await onRestore(); if (e) setErr(e); } }}
                className="flex items-center gap-1 text-[11px] font-bold text-slate-500 hover:text-amber-700 cursor-pointer"><RotateCcw className="w-3 h-3" /> استرجاع الأصل</button>
            )}
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer">إلغاء</button>
            <button type="button" disabled={busy} onClick={submit}
              className="px-5 py-2 rounded-xl bg-neutral-900 text-amber-400 text-xs font-black hover:bg-neutral-800 disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"><Save className="w-3.5 h-3.5" /> {busy ? 'جاري الحفظ...' : 'حفظ'}</button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Signature (one for the whole system)
// ---------------------------------------------------------------------------
function SignatureDialog({ value, onClose, onSave }: { value: string; onClose: () => void; onSave: (v: string) => Promise<string> }) {
  const [v, setV] = useState(value);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Modal title="توقيع الرسائل" onClose={onClose}>
      <div className="space-y-3">
        <p className="text-[11px] text-slate-500 leading-relaxed">التوقيع واحد لكل الرسائل، وبيتضاف في آخرها لو علّمتي "إضافة التوقيع".</p>
        <textarea rows={7} className={`${fieldCls} leading-relaxed`} value={v} onChange={(e) => setV(e.target.value)} placeholder={'الاسم\nالوظيفة\nتليفون: ...'} />
        {err && <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">{err}</div>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer">إلغاء</button>
          <button type="button" disabled={busy} onClick={async () => { setBusy(true); const e = await onSave(v); setBusy(false); if (e) setErr(e); }}
            className="px-5 py-2 rounded-xl bg-neutral-900 text-amber-400 text-xs font-black disabled:opacity-50 cursor-pointer">{busy ? 'جاري الحفظ...' : 'حفظ التوقيع'}</button>
        </div>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Address book
// ---------------------------------------------------------------------------
function ContactsDialog({ contacts, onClose, onChange, authHeaders }: {
  contacts: EmailContact[]; onClose: () => void; onChange: (c: EmailContact[]) => void; authHeaders: () => any;
}) {
  const [editing, setEditing] = useState<EmailContact | null>(null);
  const [err, setErr] = useState('');

  const save = async () => {
    if (!editing) return;
    const isNew = !editing.id;
    const res = await fetch(isNew ? '/api/email-contacts' : `/api/email-contacts/${editing.id}`, {
      method: isNew ? 'POST' : 'PUT', headers: authHeaders(), body: JSON.stringify(editing),
    });
    const data = await res.json();
    if (!res.ok) { setErr(data.error || 'تعذر الحفظ'); return; }
    onChange(data.contacts || []); setEditing(null); setErr('');
  };
  const remove = async (c: EmailContact) => {
    if (!window.confirm(`حذف "${c.name}"؟`)) return;
    const res = await fetch(`/api/email-contacts/${c.id}`, { method: 'DELETE', headers: authHeaders() });
    const data = await res.json();
    if (res.ok) onChange(data.contacts || []);
  };

  return (
    <Modal title="جهات الاتصال" onClose={onClose}>
      <div className="space-y-3">
        <p className="text-[11px] text-slate-500">مجموعات بريد جاهزة (مثل: المالية، Data Admin) تختاريها بدل ما تكتبي العناوين كل مرة.</p>
        {contacts.length === 0 && !editing && <p className="text-center text-xs text-slate-400 py-4">لا توجد جهات اتصال</p>}
        <ul className="divide-y divide-slate-100 border border-slate-100 rounded-xl">
          {contacts.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-2 px-3 py-2">
              <span className="min-w-0">
                <span className="block text-xs font-black text-slate-800">{c.name}</span>
                <span className="block text-[10px] text-slate-500 font-mono truncate" dir="ltr">{c.emails}</span>
              </span>
              <span className="flex shrink-0">
                <button type="button" title="تعديل" onClick={() => { setEditing({ ...c }); setErr(''); }} className="p-1.5 rounded hover:bg-slate-100 text-slate-500 cursor-pointer"><Pencil className="w-3.5 h-3.5" /></button>
                <button type="button" title="حذف" onClick={() => remove(c)} className="p-1.5 rounded hover:bg-rose-50 text-slate-500 hover:text-rose-600 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
              </span>
            </li>
          ))}
        </ul>

        {editing ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-3 space-y-2">
            <input className={fieldCls} placeholder="اسم الجهة (مثال: المالية)" value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
            <textarea rows={2} className={`${fieldCls} font-mono text-left`} dir="ltr" placeholder="a@wadidegla.com, b@wadidegla.com" value={editing.emails} onChange={(e) => setEditing({ ...editing, emails: e.target.value })} />
            {err && <div className="p-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">{err}</div>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => { setEditing(null); setErr(''); }} className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer">إلغاء</button>
              <button type="button" onClick={save} className="px-4 py-1.5 rounded-lg bg-neutral-900 text-amber-400 text-xs font-black cursor-pointer">حفظ</button>
            </div>
          </div>
        ) : (
          <button type="button" onClick={() => setEditing({ id: '', name: '', emails: '' })}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-dashed border-slate-300 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"><Plus className="w-3.5 h-3.5" /> جهة اتصال جديدة</button>
        )}
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Sent message viewer
// ---------------------------------------------------------------------------
function LogDialog({ log, member, onClose, onReuse }: { log: EmailLog; member?: any; onClose: () => void; onReuse: () => void }) {
  const ok = (log.deliveryStatus || 'sent') === 'sent';
  const row = (k: string, v: React.ReactNode) => (
    <div className="flex gap-3 text-xs py-1.5 border-b border-slate-50">
      <span className="w-20 shrink-0 font-black text-slate-500">{k}</span>
      <span className="flex-1 min-w-0 break-words text-slate-800">{v}</span>
    </div>
  );
  return (
    <Modal title="تفاصيل الرسالة" onClose={onClose} wide>
      <div className="space-y-3">
        <div className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-black ${ok ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
          {ok ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />} {ok ? 'تم الإرسال' : 'فشل الإرسال'}
        </div>
        {!ok && log.deliveryError && <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">{log.deliveryError}</div>}
        <div>
          {row('الوقت', new Date(log.sentAt).toLocaleString('ar-EG'))}
          {row('القالب', log.type)}
          {row('من', <span dir="ltr" className="font-mono">{log.sender}</span>)}
          {row('أرسلها', log.sentByName || log.sentBy || '—')}
          {row('إلى', <span dir="ltr" className="font-mono">{log.recipient}</span>)}
          {log.cc && row('CC', <span dir="ltr" className="font-mono">{log.cc}</span>)}
          {member && row('العضو', `${member.memberName} — ${member.membershipNumber} (${member.club})`)}
          {row('الموضوع', <span className="font-black">{log.subject}</span>)}
          {Array.isArray(log.attachments) && log.attachments.length > 0 &&
            row('المرفقات', log.attachments.map((a) => `${a.fileName} (${formatSize(a.size)})`).join('، '))}
        </div>
        <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-800 bg-slate-50 border border-slate-200 rounded-xl p-4 max-h-[40vh] overflow-y-auto">{log.body}</pre>
        {Array.isArray(log.attachments) && log.attachments.length > 0 && <p className="text-[10px] text-slate-400">المرفقات بتتسجل بأسمائها بس، محتوى الملفات مش محفوظ.</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer">إغلاق</button>
          <button type="button" onClick={onReuse} className="px-5 py-2 rounded-xl bg-neutral-900 text-amber-400 text-xs font-black cursor-pointer">{ok ? 'استخدميها كمسودة' : 'إعادة المحاولة (فتح في الكتابة)'}</button>
        </div>
      </div>
    </Modal>
  );
}
