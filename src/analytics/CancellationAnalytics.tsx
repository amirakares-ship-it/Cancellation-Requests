import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { CancellationRequestsSection } from './CancellationRequestsSection';
import { requestsToRecords } from './requestsToRecords';
import type { CancellationRecord } from './cancellationsProcessor';

/** Roles that may see the analytics pages (must match the server check). */
export const ANALYTICS_ROLES = ['admin', 'sector_manager'];
export const canSeeAnalytics = (role?: string) => !!role && ANALYTICS_ROLES.includes(role);

const REFRESH_MS = 15000;

interface Props {
  role?: string;
  authToken: string | null;
  fixedTab?: 'committees' | 'refunds' | 'overview';
}

/**
 * Cancellation analytics (Committees / Refund Amounts / Dashboard).
 * Reads live data from /api/analytics/cancellations (server checks the role again)
 * and refreshes every 15 seconds while the page is open.
 */
export const CancellationAnalytics: React.FC<Props> = ({ role, authToken, fixedTab }) => {
  const [records, setRecords] = useState<CancellationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const busy = useRef(false);
  const allowed = canSeeAnalytics(role);

  const load = useCallback(async () => {
    if (!authToken || !allowed || busy.current) return;
    busy.current = true;
    try {
      const res = await fetch('/api/analytics/cancellations', { headers: { Authorization: `Bearer ${authToken}` } });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error || `HTTP ${res.status}`);
      }
      const data = await res.json();
      setRecords(requestsToRecords(Array.isArray(data) ? data : []));
      setLastUpdated(new Date());
      setError(null);
    } catch (e: any) {
      setError(e?.message || 'Failed to load');
    } finally {
      setLoading(false);
      busy.current = false;
    }
  }, [authToken, allowed]);

  useEffect(() => {
    if (!allowed) return;
    load();
    const id = setInterval(() => {
      if (!document.hidden) load(); // no polling while the tab is in the background
    }, REFRESH_MS);
    const onVisible = () => { if (!document.hidden) load(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [load, allowed]);

  if (!allowed) {
    return (
      <div className="max-w-xl mx-auto mt-16 p-8 rounded-2xl border border-red-200 bg-red-50 text-center" dir="rtl">
        <ShieldAlert className="w-10 h-10 mx-auto text-red-500 mb-3" />
        <h3 className="text-lg font-black text-red-700">غير مصرح</h3>
        <p className="text-sm text-red-600 mt-1">هذه الصفحات متاحة للأدمن والـ Director فقط.</p>
      </div>
    );
  }

  return (
    <CancellationRequestsSection
      records={records}
      loading={loading}
      error={error}
      lastUpdated={lastUpdated}
      isLight
      isPresentationMode={false}
      fixedTab={fixedTab}
    />
  );
};

export default CancellationAnalytics;
