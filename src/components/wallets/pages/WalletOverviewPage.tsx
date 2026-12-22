import { useEffect, useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Copy, Download, Loader2, ReceiptText, RefreshCw, Wallet as WalletIcon } from 'lucide-react';
import { toast } from 'sonner';
import API from '@/lib/axios-client';
import InternationalTransferPanel from '@/components/wallets/InternationalTransferPanel';

type Dashboard = {
  wallet: { currency: string; accountId: string; displayName: string; status: string };
  balance: { availableMinor: number; pendingMinor: number; currentMinor: number };
  receivingAccount: null | { accountNumber: string | null; bankName: string | null; accountHolderName: string | null; status: string };
};
type Beneficiary = { id: string; recipientName: string; bankName: string | null; accountNumberLast4: string | null; status: string };
type Transaction = { id: string; date: string | null; direction: string; status: string; amountMinor: number; feeMinor: number; currency: string; reference: string | null; description: string; kind: string };
type Commission = { id: string; reference: string; grossAmountMinor: number; amountMinor: number; expectedNetMinor: number; collectedAmountMinor: number; outstandingAmountMinor: number; currency: string; status: string; createdAt: string };

const money = (minor: number, currency = 'NGN') => new Intl.NumberFormat('en-NG', { style: 'currency', currency }).format((Number(minor) || 0) / 100);
const errorMessage = (error: any, fallback: string) => error?.response?.data?.message || fallback;

export default function WalletOverviewPage() {
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [beneficiaries, setBeneficiaries] = useState<Beneficiary[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [commissions, setCommissions] = useState<Commission[]>([]);
  const [transferFeeMinor, setTransferFeeMinor] = useState<number | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [transactionType, setTransactionType] = useState<'all' | 'inflow' | 'outflow'>('all');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [banks, setBanks] = useState<Array<{ name: string; code: string }>>([]);
  const [showBeneficiary, setShowBeneficiary] = useState(false);
  const [action, setAction] = useState<'send' | 'withdraw' | null>(null);
  const [form, setForm] = useState({ accountName: '', accountNumber: '', bankCode: '', beneficiaryId: '', amount: '', password: '', mfaCode: '' });

  const selectedBank = useMemo(() => banks.find(bank => bank.code === form.bankCode), [banks, form.bankCode]);

  const load = async (type = transactionType) => {
    setLoading(true);
    try {
      const [overview, activity, payees, fees, feeQuote] = await Promise.all([
        API.get('/wallet/nuvion'), API.get('/wallet/nuvion/transactions', { params: { limit: 10, ...(type === 'all' ? {} : { type }) } }),
        API.get('/wallet/nuvion/beneficiaries'), API.get('/wallet/nuvion/commissions', { params: { limit: 50 } }), API.get('/wallet/nuvion/transfer-fee'),
      ]);
      setDashboard(overview.data);
      setTransactions(activity.data?.data || []);
      setNextCursor(activity.data?.nextCursor || null);
      setBeneficiaries(payees.data?.data || []);
      setCommissions(fees.data?.data || []);
      setTransferFeeMinor(feeQuote.data?.data?.available ? Number(feeQuote.data.data.feeMinor) : null);
    } catch (error) {
      toast.error(errorMessage(error, 'Could not load your Nuvion wallet.'));
    } finally { setLoading(false); }
  };

  useEffect(() => { void load(transactionType); }, [transactionType]);
  useEffect(() => {
    API.get('/wallet/nuvion/banks').then(({ data }) => setBanks(Array.isArray(data?.banks) ? data.banks : [])).catch(() => setBanks([]));
  }, []);

  const copyAccount = async () => {
    const value = dashboard?.receivingAccount?.accountNumber;
    if (!value) return;
    try { await navigator.clipboard.writeText(value); toast.success('Account number copied.'); }
    catch { toast.error('Could not copy the account number.'); }
  };

  const saveBeneficiary = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true);
    try {
      const { data } = await API.post('/wallet/nuvion/beneficiaries/bank', { accountName: form.accountName, accountNumber: form.accountNumber, bankCode: form.bankCode, bankName: selectedBank?.name || '', confirmOwnership: true, password: form.password, ...(form.mfaCode ? { mfaCode: form.mfaCode } : {}) });
      toast.success(data?.data?.status === 'active' ? 'Provider accepted the beneficiary routing details.' : 'Beneficiary details need review before they can be used.'); setShowBeneficiary(false); setForm(current => ({ ...current, accountName: '', accountNumber: '', bankCode: '', password: '', mfaCode: '' })); await load();
    } catch (error) { toast.error(errorMessage(error, 'Could not verify this bank account.')); }
    finally { setBusy(false); }
  };

  const submitTransfer = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true);
    try {
      const amountMinor = Math.round(Number(form.amount) * 100);
      const idempotencyKey = crypto.randomUUID().replaceAll('-', '');
      const endpoint = action === 'withdraw' ? '/wallet/nuvion/withdrawals' : '/wallet/nuvion/transfers';
      await API.post(endpoint, { beneficiaryId: form.beneficiaryId, amountMinor, password: form.password, ...(form.mfaCode ? { mfaCode: form.mfaCode } : {}) }, { headers: { 'Idempotency-Key': idempotencyKey } });
      toast.success(action === 'withdraw' ? 'Withdrawal submitted. Check its status in transaction history.' : 'Transfer submitted. Check its status in transaction history.');
      setAction(null); setForm(current => ({ ...current, amount: '', password: '', mfaCode: '' })); await load();
    } catch (error) { toast.error(errorMessage(error, 'Could not submit this transfer.')); }
    finally { setBusy(false); }
  };

  const loadMore = async () => {
    if (!nextCursor) return;
    setBusy(true);
    try { const { data } = await API.get('/wallet/nuvion/transactions', { params: { limit: 10, cursor: nextCursor, ...(transactionType === 'all' ? {} : { type: transactionType }) } }); setTransactions(items => [...items, ...(data?.data || [])]); setNextCursor(data?.nextCursor || null); }
    catch (error) { toast.error(errorMessage(error, 'Could not load more transactions.')); }
    finally { setBusy(false); }
  };

  const downloadStatement = async () => {
    try {
      const { data } = await API.get('/wallet/nuvion/statements', { params: { include_pending: true }, responseType: 'blob' });
      const url = URL.createObjectURL(data); const link = document.createElement('a'); link.href = url; link.download = `ura-wallet-statement-${new Date().toISOString().slice(0, 7)}.json`; link.click(); URL.revokeObjectURL(url);
    } catch (error) { toast.error(errorMessage(error, 'Could not download the account statement.')); }
  };

  const downloadReceipt = async (transferId: string) => {
    try {
      const { data } = await API.get(`/wallet/nuvion/transactions/${encodeURIComponent(transferId)}/receipt`);
      const blob = new Blob([JSON.stringify(data?.data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = `ura-receipt-${transferId}.json`; link.click(); URL.revokeObjectURL(url);
    } catch (error) { toast.error(errorMessage(error, 'Could not retrieve this receipt.')); }
  };

  if (loading) return <div className="flex min-h-48 items-center justify-center text-gray-500"><Loader2 className="mr-2 animate-spin" size={18} />Loading your wallet…</div>;
  if (!dashboard) return <section className="rounded-2xl border border-gray-200 bg-white p-8 text-center"><WalletIcon className="mx-auto mb-3 text-orange-600" /><h2 className="font-bold text-gray-900">URA Wallet not active</h2><p className="mt-2 text-sm text-gray-600">Finish wallet verification before using balances and transfers.</p><button className="mt-4 rounded-xl bg-gray-900 px-4 py-2 text-sm font-semibold text-white" onClick={() => { window.location.href = '/dashboard/payment-setup'; }}>Set up my wallet</button></section>;

  return <div className="space-y-6">
    <header className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-xl font-extrabold text-gray-900">URA Wallet</h1><p className="mt-1 text-sm text-gray-500">Balances and transaction details are retrieved from Nuvion.</p></div><div className="flex gap-2"><button onClick={() => void load()} className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold"><RefreshCw size={15} /> Refresh</button><button onClick={() => void downloadStatement()} className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold"><Download size={15} /> Statement</button></div></header>

    <section className="grid gap-4 sm:grid-cols-2">
      <div className="rounded-2xl bg-gray-950 p-6 text-white"><p className="text-sm text-gray-300">Available balance</p><p className="mt-2 text-3xl font-black">{money(dashboard.balance.availableMinor, dashboard.wallet.currency)}</p><p className="mt-4 text-xs text-gray-400">Spendable funds returned by Nuvion</p></div>
      <div className="rounded-2xl border border-gray-200 bg-white p-6"><p className="text-sm text-gray-500">Pending balance</p><p className="mt-2 text-3xl font-black text-gray-900">{money(dashboard.balance.pendingMinor, dashboard.wallet.currency)}</p><p className="mt-4 text-xs text-gray-500">Current account balance less available funds</p></div>
    </section>

    <section className="rounded-2xl border border-gray-200 bg-white p-5"><div className="mb-4 flex items-center justify-between"><div><h2 className="font-bold text-gray-900">Receive money</h2><p className="mt-1 text-xs text-gray-500">Share this active Nuvion account with the sender.</p></div><ArrowDownLeft className="text-emerald-600" /></div>
      {dashboard.receivingAccount?.accountNumber ? <div className="grid gap-3 rounded-xl bg-gray-50 p-4 sm:grid-cols-3"><div><p className="text-[11px] text-gray-500">Account number</p><p className="mt-1 flex items-center gap-2 font-bold">{dashboard.receivingAccount.accountNumber}<button aria-label="Copy account number" onClick={() => void copyAccount()}><Copy size={15} /></button></p></div><div><p className="text-[11px] text-gray-500">Bank</p><p className="mt-1 font-semibold">{dashboard.receivingAccount.bankName || 'Nuvion receiving bank'}</p></div><div><p className="text-[11px] text-gray-500">Account holder</p><p className="mt-1 font-semibold">{dashboard.receivingAccount.accountHolderName || 'Account holder'}</p></div></div> : <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">Your receiving account details are still being provisioned. Refresh to check the status.</p>}
    </section>

    <section className="space-y-3"><div className="flex flex-wrap gap-3"><button disabled={transferFeeMinor === null} onClick={() => { setAction('send'); setForm(current => ({ ...current, beneficiaryId: beneficiaries[0]?.id || '' })); }} className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-3 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"><ArrowUpRight size={17} /> Send money</button><button disabled={transferFeeMinor === null} onClick={() => { setAction('withdraw'); setForm(current => ({ ...current, beneficiaryId: beneficiaries[0]?.id || '' })); }} className="inline-flex items-center gap-2 rounded-xl border border-gray-300 px-4 py-3 text-sm font-bold text-gray-800 disabled:cursor-not-allowed disabled:opacity-50"><ArrowDownLeft size={17} /> Withdraw money</button><button onClick={() => setShowBeneficiary(true)} className="rounded-xl border border-gray-300 px-4 py-3 text-sm font-bold text-gray-800">Add beneficiary</button></div>{transferFeeMinor === null && <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">Transfers are unavailable until URA configures Nuvion’s provider-confirmed NGN transfer fee.</p>}</section>

    <InternationalTransferPanel />

    <section className="rounded-2xl border border-gray-200 bg-white p-5"><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="font-bold text-gray-900">Transaction history</h2><select aria-label="Filter transactions" value={transactionType} onChange={e => setTransactionType(e.target.value as 'all' | 'inflow' | 'outflow')} className="rounded-lg border px-3 py-2 text-xs"><option value="all">All activity</option><option value="inflow">Money received</option><option value="outflow">Money sent</option></select></div>{transactions.length ? <div className="divide-y">{transactions.map(row => <article key={row.id} className="flex items-center justify-between gap-3 py-3"><div className="min-w-0"><p className="truncate text-sm font-semibold text-gray-900">{row.description || row.kind}</p><p className="mt-1 text-xs text-gray-500">{row.date ? new Date(row.date).toLocaleString() : 'Date unavailable'} · {row.status}{row.feeMinor > 0 ? ` · Fee ${money(row.feeMinor, row.currency)}` : ''}</p></div><div className="flex items-center gap-3"><p className={`whitespace-nowrap text-sm font-bold ${row.direction === 'inflow' ? 'text-emerald-700' : 'text-gray-900'}`}>{row.direction === 'inflow' ? '+' : '−'}{money(row.amountMinor, row.currency)}</p><button aria-label="Download transaction receipt" title="Download receipt" onClick={() => void downloadReceipt(row.id)} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"><ReceiptText size={16} /></button></div></article>)}</div> : <p className="py-6 text-center text-sm text-gray-500">No wallet transactions yet.</p>}{nextCursor && <button disabled={busy} onClick={() => void loadMore()} className="mt-4 w-full rounded-xl border py-2 text-sm font-semibold disabled:opacity-50">{busy ? 'Loading…' : 'Load more'}</button>}</section>

    <section className="rounded-2xl border border-gray-200 bg-white p-5"><h2 className="mb-4 font-bold text-gray-900">Sales commission history</h2>{commissions.length ? <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left text-sm"><thead className="text-xs text-gray-500"><tr><th className="pb-3">Date</th><th>Gross sale</th><th>URA fee</th><th>Expected net</th><th>Status</th></tr></thead><tbody className="divide-y">{commissions.map(row => <tr key={row.id}><td className="py-3">{new Date(row.createdAt).toLocaleDateString()}</td><td>{money(row.grossAmountMinor, row.currency)}</td><td>{money(row.amountMinor, row.currency)}</td><td>{money(row.expectedNetMinor, row.currency)}</td><td className="capitalize">{row.status.replaceAll('_', ' ')}</td></tr>)}</tbody></table></div> : <p className="text-sm text-gray-500">No sales commission activity yet.</p>}</section>

    {showBeneficiary && <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"><form onSubmit={saveBeneficiary} className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl"><div><h2 className="text-lg font-extrabold">Add bank beneficiary</h2><p className="mt-1 text-sm text-gray-500">Nuvion checks the saved routing details. Confirm you own or are authorised to use this account. URA stores only the last four digits.</p></div><label className="block text-sm font-semibold">Bank<select required value={form.bankCode} onChange={e => setForm({ ...form, bankCode: e.target.value })} className="mt-1 w-full rounded-xl border p-3"><option value="">Select bank</option>{banks.map(bank => <option key={bank.code} value={bank.code}>{bank.name}</option>)}</select></label><label className="block text-sm font-semibold">Account number<input required inputMode="numeric" pattern="[0-9]{10}" maxLength={10} value={form.accountNumber} onChange={e => setForm({ ...form, accountNumber: e.target.value.replace(/\D/g, '') })} className="mt-1 w-full rounded-xl border p-3" /></label><label className="block text-sm font-semibold">Account holder name<input required value={form.accountName} onChange={e => setForm({ ...form, accountName: e.target.value })} className="mt-1 w-full rounded-xl border p-3" /></label><label className="flex gap-2 text-xs text-gray-600"><input type="checkbox" required /> I confirmed these bank details and am authorised to send money to this account.</label><label className="block text-sm font-semibold">Account password<input required type="password" autoComplete="current-password" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} className="mt-1 w-full rounded-xl border p-3" /></label><label className="block text-sm font-semibold">Two-factor code (if enabled)<input inputMode="numeric" autoComplete="one-time-code" value={form.mfaCode} onChange={e => setForm({ ...form, mfaCode: e.target.value.replace(/\D/g, '').slice(0, 10) })} className="mt-1 w-full rounded-xl border p-3" /></label><div className="flex justify-end gap-2"><button type="button" onClick={() => setShowBeneficiary(false)} className="rounded-xl border px-4 py-2 text-sm">Cancel</button><button disabled={busy} className="rounded-xl bg-gray-900 px-4 py-2 text-sm font-bold text-white">{busy ? 'Verifying…' : 'Save beneficiary'}</button></div></form></div>}

    {action && <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"><form onSubmit={submitTransfer} className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl"><h2 className="text-lg font-extrabold">{action === 'withdraw' ? 'Withdraw money' : 'Send money'}</h2><p className="text-sm text-gray-500">Available now: {money(dashboard.balance.availableMinor, dashboard.wallet.currency)}.</p><label className="block text-sm font-semibold">Beneficiary<select required value={form.beneficiaryId} onChange={e => setForm({ ...form, beneficiaryId: e.target.value })} className="mt-1 w-full rounded-xl border p-3"><option value="">Select a saved beneficiary</option>{beneficiaries.filter(item => item.status === 'active').map(item => <option key={item.id} value={item.id}>{item.recipientName} · {item.bankName} · •••• {item.accountNumberLast4}</option>)}</select></label>{!beneficiaries.some(item => item.status === 'active') && <p className="text-xs text-amber-700">Add a beneficiary and wait for provider verification before sending.</p>}<label className="block text-sm font-semibold">Amount (NGN)<input required type="number" min="1" step="0.01" value={form.amount} onChange={e => setForm({ ...form, amount: e.target.value })} className="mt-1 w-full rounded-xl border p-3" /></label><div className="rounded-xl bg-gray-50 p-3 text-sm"><p className="flex justify-between"><span>Transfer fee</span><strong>{money(transferFeeMinor ?? 0, 'NGN')}</strong></p><p className="mt-1 flex justify-between"><span>Total wallet debit</span><strong>{money(Math.round(Number(form.amount || 0) * 100) + (transferFeeMinor ?? 0), 'NGN')}</strong></p></div><label className="block text-sm font-semibold">Account password<input required type="password" autoComplete="current-password" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} className="mt-1 w-full rounded-xl border p-3" /></label><label className="block text-sm font-semibold">Two-factor code (if enabled)<input inputMode="numeric" autoComplete="one-time-code" value={form.mfaCode} onChange={e => setForm({ ...form, mfaCode: e.target.value.replace(/\D/g, '').slice(0, 10) })} className="mt-1 w-full rounded-xl border p-3" /></label><div className="flex justify-end gap-2"><button type="button" onClick={() => setAction(null)} className="rounded-xl border px-4 py-2 text-sm">Cancel</button><button disabled={busy || transferFeeMinor === null || !beneficiaries.some(item => item.status === 'active')} className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-bold text-white">{busy ? 'Submitting…' : 'Authorise transfer'}</button></div></form></div>}
  </div>;
}
