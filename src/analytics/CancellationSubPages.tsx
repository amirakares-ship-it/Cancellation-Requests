import React, { useMemo, useState } from 'react';
import {
  Banknote, CalendarDays, ChevronDown, ChevronRight, CreditCard, FileText, Gavel, Globe2, Hash, Layers, Receipt, Sigma, Users, X,
} from 'lucide-react';
import {
  CancellationRecord, DURATION_GROUPS, DurationGroup, UNSPECIFIED, chartGroupOf, committeeStats, fmtMoney, fmtNum, fmtShort,
  refundAmountsStats, committeeYearOf,
} from './cancellationsProcessor';

/* ------------------------------------------------------------------ */
/*  Shared                                                             */
/* ------------------------------------------------------------------ */

const Card: React.FC<{
  isLight: boolean; title: string; icon: React.ReactNode; accent: string; children: React.ReactNode;
  onClick?: () => void; selected?: boolean;
}> = ({ isLight, title, icon, accent, children, onClick, selected }) => (
  <div
    onClick={onClick}
    role={onClick ? 'button' : undefined}
    className={`rounded-2xl p-4 border relative overflow-hidden transition-all ${onClick ? 'cursor-pointer hover:-translate-y-0.5 hover:shadow-lg' : ''} ${
      selected ? 'ring-2 ring-indigo-500 border-indigo-500' : isLight ? 'border-slate-200/80' : 'border-slate-800'
    } ${isLight ? 'bg-white text-slate-800 shadow-xs' : 'bg-slate-900 text-slate-100 shadow-md'}`}
  >
    <div className={`absolute top-0 left-0 right-0 h-1 bg-gradient-to-r ${accent}`} />
    <div className={`flex items-center gap-1.5 text-xs font-bold mb-2 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
      <div className={`p-1 rounded-lg ${isLight ? 'bg-slate-100 text-slate-600' : 'bg-slate-800 text-slate-300'}`}>{icon}</div>
      <span dir="auto" className="truncate">{title}</span>
    </div>
    {children}
  </div>
);

const Chip: React.FC<{ label: string; value: string; onClear?: () => void }> = ({ label, value, onClear }) => (
  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-black bg-indigo-600 text-white shadow-sm shadow-indigo-600/30">
    <span className="text-indigo-200 text-xs font-bold">{label}:</span> {value}
    {onClear && (
      <button onClick={onClear} className="ml-0.5 p-0.5 rounded-full hover:bg-white/20 cursor-pointer" title="Clear">
        <X className="w-3 h-3" />
      </button>
    )}
  </span>
);

const fmtDate = (iso: string): string => {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-').map(Number);
  const mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1];
  return `${d} ${mon} ${y}`;
};

/* ------------------------------------------------------------------ */
/*  Committees                                                         */
/* ------------------------------------------------------------------ */

export const CommitteesTab: React.FC<{ records: CancellationRecord[]; isLight: boolean }> = ({ records, isLight }) => {
  const [year, setYear] = useState('ALL');
  const [open, setOpen] = useState<Record<string, boolean>>({});

  const stats = useMemo(() => committeeStats(records, year), [records, year]);
  const allYearsOptions = useMemo(() => committeeStats(records, 'ALL').allYears, [records]);

  // newest year is open by default; the user can open / close any year
  const isOpen = (y: string, idx: number) => (y in open ? open[y] : idx === 0);
  const toggle = (y: string, idx: number) => setOpen(o => ({ ...o, [y]: !isOpen(y, idx) }));

  const sub = isLight ? 'text-slate-500' : 'text-slate-400';
  const strong = isLight ? 'text-slate-900' : 'text-white';
  const hasCommittees = records.some(r => r.committeeNo);

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Filter */}
      <div className={`rounded-2xl border p-4 flex flex-wrap items-center gap-4 ${isLight ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-800'}`}>
        <label className={`flex items-center gap-2 text-xs font-bold ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
          <CalendarDays className="w-4 h-4 text-indigo-500" />
          <span className="uppercase tracking-wider">Year (سنة رقم اللجنة)</span>
          <select
            value={year}
            onChange={e => setYear(e.target.value)}
            className={`rounded-lg border px-3 py-1.5 text-sm font-semibold cursor-pointer focus:outline-none focus:ring-1 focus:ring-indigo-500 ${
              year !== 'ALL'
                ? 'bg-indigo-600/15 border-indigo-500/50 text-indigo-500'
                : isLight ? 'bg-slate-100 border-slate-200 text-slate-800' : 'bg-slate-950 border-slate-800 text-slate-200'
            }`}
          >
            <option value="ALL">All</option>
            {allYearsOptions.map(y => <option key={y} value={y}>{y}</option>)}
          </select>
        </label>
        {year !== 'ALL' && <Chip label="Year" value={year} onClear={() => setYear('ALL')} />}
      </div>

      {/* Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card isLight={isLight} title="# Committees" icon={<Gavel className="w-3.5 h-3.5" />} accent="from-indigo-500 to-blue-500">
          <div className={`text-2xl font-black tracking-tight ${strong}`}>{fmtNum(stats.committeesCount)}</div>
          <div className={`mt-2 pt-1.5 border-t text-[11px] ${isLight ? 'border-slate-100' : 'border-slate-800/60'} ${sub}`}>عدد أرقام اللجان</div>
        </Card>
        <Card isLight={isLight} title="# Requests" icon={<FileText className="w-3.5 h-3.5" />} accent="from-emerald-500 to-teal-500">
          <div className="text-2xl font-black tracking-tight text-emerald-500">{fmtNum(stats.requestsCount)}</div>
          <div className={`mt-2 pt-1.5 border-t text-[11px] ${isLight ? 'border-slate-100' : 'border-slate-800/60'} ${sub}`}>عدد طلبات الإلغاء</div>
        </Card>
        <Card isLight={isLight} title="Average" icon={<Sigma className="w-3.5 h-3.5" />} accent="from-amber-500 to-orange-500">
          <div className="text-2xl font-black tracking-tight text-amber-500">{stats.average.toFixed(1)}</div>
          <div className={`mt-2 pt-1.5 border-t text-[11px] ${isLight ? 'border-slate-100' : 'border-slate-800/60'} ${sub}`}>متوسط طلبات الإلغاء في اللجنة</div>
        </Card>
      </div>

      {/* Table */}
      {!hasCommittees ? (
        <div className={`rounded-2xl border p-10 text-center text-sm ${isLight ? 'bg-white border-slate-200 text-slate-500' : 'bg-slate-900 border-slate-800 text-slate-400'}`}>
          No «رقم اللجنة» data found in the sheet.
        </div>
      ) : stats.years.length === 0 ? (
        <div className={`rounded-2xl border p-10 text-center text-sm ${isLight ? 'bg-white border-slate-200 text-slate-500' : 'bg-slate-900 border-slate-800 text-slate-400'}`}>
          No committees for the selected year.
        </div>
      ) : (
        <div className={`rounded-2xl border overflow-hidden shadow-sm ${isLight ? 'border-slate-200' : 'border-slate-800'}`}>
          <table className="w-full border-collapse text-center">
            <thead>
              <tr className={`${isLight ? 'bg-slate-800 text-white' : 'bg-slate-950 text-slate-100'} text-xs sm:text-sm font-bold border-b-2 border-slate-700`}>
                <th className="py-3.5 px-3 text-left w-[28%]">Year</th>
                <th className="py-3.5 px-3">Committee No</th>
                <th className="py-3.5 px-3">Committee Approval date</th>
                <th className="py-3.5 px-3">Period</th>
              </tr>
            </thead>
            {stats.years.map((y, idx) => {
              const opened = isOpen(y.year, idx);
              return (
                <tbody key={y.year} className={isLight ? 'bg-white' : 'bg-slate-900'}>
                  <tr
                    onClick={() => toggle(y.year, idx)}
                    className={`cursor-pointer border-t ${isLight ? 'border-slate-200 bg-slate-100 hover:bg-slate-200/70' : 'border-slate-800 bg-slate-800/60 hover:bg-slate-800'}`}
                  >
                    <td colSpan={4} className="py-3 px-3 text-left">
                      <div className="flex items-center gap-2">
                        {opened ? <ChevronDown className="w-5 h-5 text-indigo-500" /> : <ChevronRight className="w-5 h-5 text-indigo-500" />}
                        <span className={`text-base font-black ${strong}`}>{y.year}</span>
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-500 border border-indigo-500/30">
                          {y.committees.length} {y.committees.length === 1 ? 'committee' : 'committees'}
                        </span>
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-500 border border-emerald-500/30">
                          {fmtNum(y.requests)} requests
                        </span>
                      </div>
                    </td>
                  </tr>
                  {opened && y.committees.map((c, i) => (
                    <tr key={c.key} className={`border-t text-sm ${isLight ? 'border-slate-100 text-slate-800' : 'border-slate-800/70 text-slate-200'} ${
                      i % 2 === 1 ? (isLight ? 'bg-slate-50/70' : 'bg-slate-900/50') : ''}`}>
                      <td className="py-2.5 px-3" />
                      <td className="py-2.5 px-3 font-bold" dir="auto">{c.label}</td>
                      <td className="py-2.5 px-3 font-mono font-semibold">{fmtDate(c.date)}</td>
                      <td className="py-2.5 px-3 font-semibold">
                        {c.period ? <span className="px-2.5 py-0.5 rounded-full bg-purple-500/10 text-purple-500 border border-purple-500/30 font-bold">{c.period}</span> : <span className={sub}>—</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              );
            })}
          </table>
        </div>
      )}
    </div>
  );
};

/* ------------------------------------------------------------------ */
/*  Refund Amounts                                                     */
/* ------------------------------------------------------------------ */

const DURATION_META: Record<DurationGroup, { title: string; hint: string; accent: string; color: string }> = {
  'Less Month': { title: 'Less Month', hint: 'أقل من شهر', accent: 'from-sky-500 to-cyan-500', color: 'text-sky-500' },
  'Less 3 Months': { title: 'Less 3 Months', hint: 'من شهر لأقل من 3 شهور', accent: 'from-violet-500 to-purple-500', color: 'text-violet-500' },
  'Over 3 Months': { title: 'Over 3 Months', hint: '3 شهور فأكثر', accent: 'from-rose-500 to-pink-500', color: 'text-rose-500' },
};

const PAY_GROUPS = ['Companies', 'International', 'Other methods'];

export const RefundAmountsTab: React.FC<{ records: CancellationRecord[]; isLight: boolean }> = ({ records: pageRecords, isLight }) => {
  const [group, setGroup] = useState<DurationGroup | 'ALL'>('ALL');
  const [year, setYear] = useState('ALL'); // year of رقم اللجنة
  const [pay, setPay] = useState('ALL'); // 'g:<group>' (grouped) | 'o:<method>' (ungrouped)

  const years = useMemo(() => Array.from(new Set<string>(pageRecords.map(committeeYearOf).filter(Boolean))).sort(), [pageRecords]);
  const groupsPresent = useMemo(() => PAY_GROUPS.filter(g => pageRecords.some(r => chartGroupOf(r) === g)), [pageRecords]);
  const methods = useMemo(
    () => Array.from(new Set<string>(pageRecords.map(r => r.paymentMethod || UNSPECIFIED))).sort((a, b) => a.localeCompare(b, 'ar')),
    [pageRecords]
  );

  const records = useMemo(
    () => pageRecords.filter(r => {
      if (year !== 'ALL' && committeeYearOf(r) !== year) return false;
      if (pay.startsWith('g:') && chartGroupOf(r) !== pay.slice(2)) return false;
      if (pay.startsWith('o:') && (r.paymentMethod || UNSPECIFIED) !== pay.slice(2)) return false;
      return true;
    }),
    [pageRecords, year, pay]
  );

  const stats = useMemo(() => refundAmountsStats(records, group), [records, group]);
  const total = records.length;
  const selectCls = (active: boolean) =>
    `rounded-lg border px-3 py-1.5 text-sm font-semibold cursor-pointer focus:outline-none focus:ring-1 focus:ring-indigo-500 ${
      active ? 'bg-indigo-600/15 border-indigo-500/50 text-indigo-500'
        : isLight ? 'bg-slate-100 border-slate-200 text-slate-800' : 'bg-slate-950 border-slate-800 text-slate-200'}`;
  const sub = isLight ? 'text-slate-500' : 'text-slate-400';
  const strong = isLight ? 'text-slate-900' : 'text-white';
  const divider = isLight ? 'border-slate-100' : 'border-slate-800/60';

  const amountCard = (title: string, arabic: string, box: { amount: number; count: number }, icon: React.ReactNode, accent: string, color: string) => (
    <Card isLight={isLight} title={title} icon={icon} accent={accent}>
      <div className={`text-2xl font-black tracking-tight ${color}`}>EGP {fmtShort(box.amount)}</div>
      <div className={`flex items-center justify-between mt-2 pt-1.5 border-t text-[11px] font-mono ${divider} ${sub}`}>
        <span>EGP {fmtMoney(box.amount)}</span>
        <span className="font-sans font-bold text-[10px] px-2 py-0.5 rounded-full border bg-indigo-500/10 text-indigo-500 border-indigo-500/30"># {fmtNum(box.count)}</span>
      </div>
      <div className={`mt-1 text-[10px] ${sub}`} dir="auto">{arabic}</div>
    </Card>
  );

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Filters of this page */}
      <div className={`rounded-2xl border p-4 flex flex-wrap items-center gap-x-6 gap-y-3 ${isLight ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-800'}`}>
        <label className={`flex items-center gap-2 text-xs font-bold ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
          <CalendarDays className="w-4 h-4 text-indigo-500" />
          <span className="uppercase tracking-wider">Year (سنة رقم اللجنة)</span>
          <select value={year} onChange={e => setYear(e.target.value)} className={selectCls(year !== 'ALL')}>
            <option value="ALL">All</option>
            {years.map(y => <option key={y} value={y}>{y}</option>)}
          </select>
        </label>
        <label className={`flex items-center gap-2 text-xs font-bold ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
          <CreditCard className="w-4 h-4 text-indigo-500" />
          <span className="uppercase tracking-wider">Payment method</span>
          <select value={pay} onChange={e => setPay(e.target.value)} dir="auto" className={`${selectCls(pay !== 'ALL')} max-w-[240px]`}>
            <option value="ALL">All</option>
            <optgroup label="Grouped">
              {groupsPresent.map(g => <option key={g} value={`g:${g}`}>{g}</option>)}
            </optgroup>
            <optgroup label="Ungrouped">
              {methods.map(m => <option key={m} value={`o:${m}`}>{m}</option>)}
            </optgroup>
          </select>
        </label>
        {year !== 'ALL' && <Chip label="Year" value={year} onClear={() => setYear('ALL')} />}
        {pay !== 'ALL' && <Chip label="Payment" value={pay.slice(2)} onClear={() => setPay('ALL')} />}
      </div>

      {/* Duration cards — click to filter everything below */}
      <div>
        <div className={`flex items-center gap-2 text-xs font-bold uppercase tracking-wider mb-2.5 ${sub}`}>
          <span className="text-indigo-500"><CalendarDays className="w-4 h-4" /></span>
          Subscription period (تصنيف فترة الاشتراك) — click a card to filter
          {group !== 'ALL' && <Chip label="Period" value={group} onClear={() => setGroup('ALL')} />}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          <Card isLight={isLight} title="All Requests" icon={<Layers className="w-3.5 h-3.5" />} accent="from-indigo-500 to-blue-500"
            selected={group === 'ALL'} onClick={() => setGroup('ALL')}>
            <div className="flex items-baseline justify-between gap-2">
              <span className={`text-2xl font-black tracking-tight ${strong}`}>{fmtNum(total)}</span>
              <span className="text-sm font-black text-indigo-500">100%</span>
            </div>
            <div className={`mt-2 pt-1.5 border-t text-[11px] ${divider} ${sub}`} dir="auto">كل الطلبات · بدون فلتر مدة</div>
          </Card>
          {DURATION_GROUPS.map(g => {
            const m = DURATION_META[g];
            const c = stats.durationCounts[g];
            return (
              <Card key={g} isLight={isLight} title={m.title} icon={<Users className="w-3.5 h-3.5" />} accent={m.accent}
                selected={group === g} onClick={() => setGroup(group === g ? 'ALL' : g)}>
                <div className="flex items-baseline justify-between gap-2">
                  <span className={`text-2xl font-black tracking-tight ${strong}`}>{fmtNum(c)}</span>
                  <span className={`text-sm font-black ${m.color}`}>{total ? ((c / total) * 100).toFixed(1) : '0.0'}%</span>
                </div>
                <div className={`mt-2 pt-1.5 border-t text-[11px] ${divider} ${sub}`} dir="auto">عدد الطلبات · {m.hint}</div>
              </Card>
            );
          })}
        </div>
        {stats.unclassified > 0 && (
          <div className={`mt-2 text-[11px] ${sub}`}>{fmtNum(stats.unclassified)} requests have no subscription period (not counted in the cards above).</div>
        )}
      </div>

      {/* Amount cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        {amountCard('Refund amount', 'مبلغ الاسترداد', stats.refund, <Banknote className="w-3.5 h-3.5" />, 'from-emerald-500 to-teal-500', 'text-emerald-500')}
        {amountCard('Beneficial Fees', 'مقابل الانتفاع', stats.benefit, <Receipt className="w-3.5 h-3.5" />, 'from-indigo-500 to-blue-500', 'text-indigo-500')}
        {amountCard('Admin Fees', 'المصاريف الإدارية', stats.admin, <Hash className="w-3.5 h-3.5" />, 'from-amber-500 to-orange-500', 'text-amber-500')}
        {amountCard('Visa Fees 2%', 'مصاريف الفيزا 2%', stats.visa, <CreditCard className="w-3.5 h-3.5" />, 'from-fuchsia-500 to-pink-500', 'text-fuchsia-500')}
        <Card isLight={isLight} title="International" icon={<Globe2 className="w-3.5 h-3.5" />} accent="from-purple-500 to-violet-500">
          {(stats.international.length > 0 ? stats.international : [{ currency: 'SAR', amount: 0, count: 0 }]).map(w => (
            <div key={w.currency} className="flex items-baseline justify-between gap-2">
              <span className="text-2xl font-black tracking-tight text-purple-500">
                {fmtMoney(w.amount)} <span className="text-sm font-bold" dir="auto">{w.currency}</span>
              </span>
              <span className="font-sans font-bold text-[10px] px-2 py-0.5 rounded-full border bg-purple-500/10 text-purple-500 border-purple-500/30"># {fmtNum(w.count)}</span>
            </div>
          ))}
          <div className={`mt-2 pt-1.5 border-t text-[10px] ${divider} ${sub}`} dir="auto">العضويات الدولية · بعملتها</div>
        </Card>
      </div>

      {!stats.hasFeeColumns && (
        <div className="p-3 rounded-xl border text-xs bg-amber-500/10 border-amber-500/30 text-amber-600">
          The fee cards are empty because the uploaded sheet has no «مقابل الانتفاع» / «المصاريف الإدارية» / «مصاريف الفيزا 2%» data yet. Upload the sheet again with these columns.
        </div>
      )}
    </div>
  );
};
