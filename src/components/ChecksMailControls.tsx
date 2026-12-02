import React, { useState } from 'react';
import { Check, X, Send, Edit3 } from 'lucide-react';

// Shared pieces for the checks e-mails (استفسار شيكات / إرسال شيكات):
// several recipients + CC, edited in one place and confirmed before an approved request is sent.

export interface MailRecipient {
  name: string;
  email: string; // one or several addresses (comma / semicolon / new line)
  cc?: string;
}

export const parseEmails = (v: string): string[] => v.split(/[,;\n\r،؛]+/).map((x) => x.trim()).filter(Boolean);
const isValidEmail = (v: string) => /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/.test(v);

/** '' when everything is fine, otherwise a message naming the wrong addresses. */
export const emailListError = (value: string, required: boolean): string => {
  const list = parseEmails(value);
  if (required && list.length === 0) return 'أدخلي إيميل واحد على الأقل في خانة إلى';
  const bad = list.filter((a) => !isValidEmail(a));
  return bad.length ? `عناوين غير صحيحة: ${bad.join('، ')}` : '';
};

const inputCls = 'w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-sky-400/40';

/** Read-only view of who gets the mail. */
export function RecipientSummary({ recipient }: { recipient?: MailRecipient | null }) {
  if (!recipient) return <span className="font-black text-slate-800">—</span>;
  const to = parseEmails(recipient.email);
  const cc = parseEmails(recipient.cc || '');
  return (
    <div className="space-y-1">
      <div><span className="font-bold text-slate-500">إلى: </span><span className="font-black text-slate-800">{recipient.name}</span>
        <span className="text-slate-600 font-mono" dir="ltr"> {to.join(' ; ')}</span></div>
      <div><span className="font-bold text-slate-500">CC: </span>
        {cc.length ? <span className="text-slate-600 font-mono" dir="ltr">{cc.join(' ; ')}</span> : <span className="text-slate-400">لا يوجد</span>}</div>
    </div>
  );
}

/** Edit the saved recipients (name, To, CC). */
export function RecipientEditor({ draft, onChange, onSave, onCancel, error }: {
  draft: MailRecipient; onChange: (d: MailRecipient) => void; onSave: () => void; onCancel: () => void; error?: string;
}) {
  return (
    <div className="space-y-2 w-full">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <div>
          <label className="block text-[10px] font-bold text-slate-500 mb-1">اسم المستلم (للتحية)</label>
          <input className={inputCls} value={draft.name} onChange={(e) => onChange({ ...draft, name: e.target.value })} />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-[10px] font-bold text-slate-500 mb-1">إلى — أكتر من إيميل بفاصلة</label>
          <input className={`${inputCls} font-mono text-left`} dir="ltr" placeholder="a@wadidegla.com, b@wadidegla.com" value={draft.email} onChange={(e) => onChange({ ...draft, email: e.target.value })} />
        </div>
      </div>
      <div>
        <label className="block text-[10px] font-bold text-slate-500 mb-1">CC (اختياري) — أكتر من إيميل بفاصلة</label>
        <input className={`${inputCls} font-mono text-left`} dir="ltr" value={draft.cc || ''} onChange={(e) => onChange({ ...draft, cc: e.target.value })} />
      </div>
      {error && <p className="text-[11px] font-bold text-rose-600">{error}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={onSave} className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg text-xs font-bold cursor-pointer hover:bg-emerald-100"><Check className="w-3.5 h-3.5" /> حفظ</button>
        <button type="button" onClick={onCancel} className="inline-flex items-center gap-1 px-3 py-1.5 bg-slate-100 text-slate-600 rounded-lg text-xs font-bold cursor-pointer hover:bg-slate-200"><X className="w-3.5 h-3.5" /> إلغاء</button>
      </div>
    </div>
  );
}

export function EditButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} title="تعديل المستلمين"
      className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"><Edit3 className="w-3.5 h-3.5" /></button>
  );
}

/**
 * Shown when the admin accepts a request: the e-mail is sent ONLY after this is confirmed.
 * To / CC start from the saved recipients and can be changed for this one send.
 */
export function ApproveSendDialog({ title, memberLine, recipient, busy, onConfirm, onClose }: {
  title: string; memberLine: string; recipient?: MailRecipient | null; busy: boolean;
  onConfirm: (v: { to: string; cc: string }) => void; onClose: () => void;
}) {
  const [to, setTo] = useState(parseEmails(recipient?.email || '').join(', '));
  const [cc, setCc] = useState(parseEmails(recipient?.cc || '').join(', '));
  const [err, setErr] = useState('');

  const confirm = () => {
    const e = emailListError(to, true) || emailListError(cc, false);
    if (e) { setErr(e); return; }
    setErr('');
    onConfirm({ to: parseEmails(to).join(', '), cc: parseEmails(cc).join(', ') });
  };

  return (
    <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-50" onClick={onClose} dir="rtl">
      <div className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-xl space-y-3 text-right" onClick={(e) => e.stopPropagation()}>
        <h4 className="text-sm font-black text-slate-900">{title}</h4>
        <p className="text-xs text-slate-500">{memberLine}</p>
        <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-900">
          الإيميل مش بيتبعت غير لما تضغطي "قبول وإرسال". لو رفضتي الطلب مفيش أي إيميل بيتبعت.
        </div>
        <div>
          <label className="block text-[11px] font-bold text-slate-500 mb-1">إلى — أكتر من إيميل بفاصلة</label>
          <input className={`${inputCls} font-mono text-left`} dir="ltr" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        <div>
          <label className="block text-[11px] font-bold text-slate-500 mb-1">CC (اختياري)</label>
          <input className={`${inputCls} font-mono text-left`} dir="ltr" value={cc} onChange={(e) => setCc(e.target.value)} />
        </div>
        {err && <p className="text-[11px] font-bold text-rose-600">{err}</p>}
        <div className="flex items-center gap-2 justify-end pt-1">
          <button type="button" onClick={onClose} className="px-4 py-2 text-xs font-bold text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer">إلغاء</button>
          <button type="button" onClick={confirm} disabled={busy}
            className="px-5 py-2 text-xs font-black bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-lg cursor-pointer inline-flex items-center gap-1.5">
            <Send className="w-3.5 h-3.5" /> {busy ? 'جاري الإرسال...' : 'قبول وإرسال'}
          </button>
        </div>
      </div>
    </div>
  );
}
