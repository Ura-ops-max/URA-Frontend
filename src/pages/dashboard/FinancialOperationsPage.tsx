import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, RefreshCw, ShieldCheck } from 'lucide-react';
import API from '@/lib/axios-client';

type Overview = {
  generatedAt: string;
  summary: Record<string, number | Array<{ _id: string; amountMinor: number; count: number }> | Record<string, number>>;
  recentEvents: Array<{ provider: string; environment: string; event: string; resourceId?: string; status?: string; receivedAt: string }>;
  recentSettlementIssues: Array<{ provider: string; reference: string; amountMinor: number; currency: string; status: string }>;
  recentWithdrawals: Array<{ reference: string; amountMinor: number; currency: string; status: string }>;
  recentAudit: Array<{ action: string; subjectType: string; subjectId: string; provider?: string; environment?: string; createdAt: string }>;
  recentUnmatched: Array<{ provider: string; environment: string; financialTransactionId: string; providerReference?: string; eventType: string; receivedAt: string }>;
};

const labelize = (value: string) => value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
const money = (minor: number, currency = 'NGN') => new Intl.NumberFormat('en-NG', { style: 'currency', currency }).format((minor || 0) / 100);

export default function FinancialOperationsPage() {
  const [data, setData] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { const response = await API.get('/admin/financial/overview', { timeout: 12000 }); setData(response.data); }
    catch (failure: any) { setError(failure?.response?.status === 403 ? 'You do not have access to financial operations.' : failure?.response?.data?.message || 'Financial operations are temporarily unavailable.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const summary = data?.summary || {};
  const cards = [
    ['Wallets', summary.walletCount], ['Pending commissions', summary.pendingCommissions], ['Commission exceptions', summary.failedCommissions], ['Settlements pending', summary.pendingSettlements], ['Settlement exceptions', summary.failedSettlements], ['Unmatched transactions', summary.unmatchedTransactions], ['Withdrawal exceptions', summary.failedWithdrawals], ['International transfers pending', summary.pendingInternationalTransfers], ['Financial jobs', summary.queuedFinancialJobs],
  ] as const;

  if (loading && !data) return <div className="mx-auto max-w-6xl p-8 text-sm text-slate-600">Loading financial operations…</div>;
  return <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-8">
    <header className="flex flex-wrap items-center justify-between gap-4">
      <div><p className="flex items-center gap-2 text-sm font-semibold text-emerald-700"><ShieldCheck size={17} /> Internal operations</p><h1 className="mt-1 text-2xl font-bold text-slate-950">Financial monitoring</h1><p className="mt-1 text-sm text-slate-600">Provider events, commissions, wallet activity, and settlement exceptions.</p></div>
      <button onClick={() => void load()} disabled={loading} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50"><RefreshCw size={16} className={loading ? 'animate-spin' : ''} /> Refresh</button>
    </header>
    {error && <section role="alert" className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"><AlertTriangle size={18} className="mt-0.5 shrink-0" />{error}</section>}
    {data && <>
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{cards.map(([title, value]) => <article key={title} className="rounded-2xl border border-slate-200 bg-white p-4"><p className="text-sm text-slate-500">{title}</p><p className="mt-2 text-2xl font-bold text-slate-950">{typeof value === 'number' ? value.toLocaleString() : '—'}</p></article>)}</section>
      <section className="rounded-2xl border border-slate-200 bg-white p-4"><h2 className="font-semibold">Commission revenue confirmed</h2><div className="mt-3 flex flex-wrap gap-3">{Array.isArray(summary.collectedCommissions) && summary.collectedCommissions.length ? summary.collectedCommissions.map((row) => <span key={row._id} className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-900">{money(row.amountMinor, row._id)} · {row.count} collected</span>) : <p className="text-sm text-slate-500">No commissions confirmed as collected yet.</p>}</div></section>
      <section className="grid gap-5 lg:grid-cols-2">
        <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white"><h2 className="border-b border-slate-100 px-4 py-3 font-semibold">Recent provider events</h2><div className="divide-y divide-slate-100">{data.recentEvents.length ? data.recentEvents.map((event, index) => <div key={`${event.provider}-${event.resourceId}-${index}`} className="flex items-center justify-between gap-3 px-4 py-3 text-sm"><div><p className="font-medium text-slate-900">{event.provider} · {event.event}</p><p className="text-xs text-slate-500">{event.environment}{event.resourceId ? ` · ${event.resourceId}` : ''}</p></div><time className="shrink-0 text-xs text-slate-500">{new Date(event.receivedAt).toLocaleString()}</time></div>) : <p className="p-4 text-sm text-slate-500">No provider events recorded.</p>}</div></article>
        <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white"><h2 className="border-b border-slate-100 px-4 py-3 font-semibold">Settlement and transfer exceptions</h2><div className="divide-y divide-slate-100">{[...data.recentSettlementIssues.map((row) => ({ ...row, kind: 'Settlement' })), ...data.recentWithdrawals.map((row) => ({ ...row, kind: 'Withdrawal' }))].length ? [...data.recentSettlementIssues.map((row) => ({ ...row, kind: 'Settlement' })), ...data.recentWithdrawals.map((row) => ({ ...row, kind: 'Withdrawal' }))].map((row) => <div key={`${row.kind}-${row.reference}`} className="flex items-center justify-between gap-3 px-4 py-3 text-sm"><div><p className="font-medium text-slate-900">{row.kind} · {row.reference}</p><p className="text-xs text-slate-500">{money(row.amountMinor, row.currency)} · {labelize(row.status)}</p></div><span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">{labelize(row.status)}</span></div>) : <p className="p-4 text-sm text-slate-500">No settlement or transfer exceptions.</p>}</div></article>
      </section>
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white"><h2 className="border-b border-slate-100 px-4 py-3 font-semibold">Financial audit records</h2><div className="divide-y divide-slate-100">{data.recentAudit.length ? data.recentAudit.map((row, index) => <div key={`${row.action}-${row.subjectId}-${index}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"><div><p className="font-medium text-slate-900">{labelize(row.action)} · {labelize(row.subjectType)}</p><p className="text-xs text-slate-500">{row.subjectId}{row.provider ? ` · ${row.provider} ${row.environment || ''}` : ''}</p></div><time className="text-xs text-slate-500">{new Date(row.createdAt).toLocaleString()}</time></div>) : <p className="p-4 text-sm text-slate-500">No financial audit actions recorded.</p>}</div></section>
      <section className="overflow-hidden rounded-2xl border border-amber-200 bg-white"><h2 className="border-b border-amber-100 px-4 py-3 font-semibold">Unmatched or reviewed provider transactions</h2><div className="divide-y divide-slate-100">{data.recentUnmatched.length ? data.recentUnmatched.map((row) => <div key={`${row.provider}-${row.financialTransactionId}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"><div><p className="font-medium text-slate-900">{row.provider} · {row.eventType}</p><p className="text-xs text-slate-500">{row.financialTransactionId}{row.providerReference ? ` · ${row.providerReference}` : ''} · {row.environment}</p></div><time className="text-xs text-slate-500">{new Date(row.receivedAt).toLocaleString()}</time></div>) : <p className="p-4 text-sm text-slate-500">No unmatched transactions.</p>}</div></section>
      <section className="grid gap-4 sm:grid-cols-2">
        {[
          ['Wallet status', 'walletByStatus'], ['Wallet onboarding / KYC', 'onboardingByStatus'],
          ['Financial entity review', 'financialEntityByStatus'], ['Merchant approval', 'legalMerchantByStatus'],
          ['Settlement destination', 'destinationByStatus'],
        ].map(([title, key]) => <article key={key} className="rounded-2xl border border-slate-200 bg-white p-4"><h2 className="font-semibold">{title}</h2><div className="mt-3 flex flex-wrap gap-2">{Object.entries((summary[key] || {}) as Record<string, number>).map(([status, count]) => <span key={status} className="rounded-full bg-slate-100 px-3 py-1.5 text-sm text-slate-700">{labelize(status)} <strong>{count}</strong></span>)}</div></article>)}
      </section>
      <p className="text-xs text-slate-500">Snapshot at {new Date(data.generatedAt).toLocaleString()}. Sensitive identity and bank data are not displayed.</p>
    </>}
  </main>;
}
