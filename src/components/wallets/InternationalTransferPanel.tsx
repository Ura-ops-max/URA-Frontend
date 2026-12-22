import { useEffect, useMemo, useState } from 'react';
import { ArrowRightLeft, Clock3, Download, Loader2, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import API from '@/lib/axios-client';

type Route = { country: string; currency: string; scheme: string; feeMinor: number | null };
type Beneficiary = { id: string; recipientName: string; country: string; currency: string; bankName: string | null; accountNumberLast4: string | null; status: string };
type Quote = { id: string; sourceCurrency: string; targetCurrency: string; sourceAmountMinor: number; targetAmountMinor: number; exchangeRate: number; feeMinor: number | null; expiresAt: number; validForSeconds: number; feeConfigured: boolean };
type Transfer = { id: string; reference: string; transferId?: string; status: string; sourceAmountMinor: number; targetAmountMinor: number; feeMinor: number | null };

const money = (minor: number, currency: string) => {
  const formatter = new Intl.NumberFormat('en-NG', { style: 'currency', currency });
  const digits = formatter.resolvedOptions().maximumFractionDigits ?? 2;
  return formatter.format((Number(minor) || 0) / (10 ** digits));
};
const errorMessage = (error: any, fallback: string) => error?.response?.data?.message || fallback;
const blankBeneficiary = { recipientName: '', accountNumber: '', bankName: '', sortCode: '', iban: '', routingNumber: '', accountType: 'checking', line1: '', city: '', state: '', postalCode: '', password: '', mfaCode: '' };

export default function InternationalTransferPanel() {
  const [routes, setRoutes] = useState<Route[]>([]);
  const [beneficiaries, setBeneficiaries] = useState<Beneficiary[]>([]);
  const [country, setCountry] = useState('');
  const [currency, setCurrency] = useState('');
  const [beneficiaryId, setBeneficiaryId] = useState('');
  const [amount, setAmount] = useState('');
  const [quote, setQuote] = useState<Quote | null>(null);
  const [remaining, setRemaining] = useState(0);
  const [transfer, setTransfer] = useState<Transfer | null>(null);
  const [transferRequestKey, setTransferRequestKey] = useState('');
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(blankBeneficiary);
  const route = useMemo(() => routes.find(item => item.country === country && item.currency === currency), [routes, country, currency]);
  const countryOptions = useMemo(() => [...new Set(routes.map(item => item.country))], [routes]);
  const currencyOptions = useMemo(() => [...new Set(routes.filter(item => item.country === country).map(item => item.currency))], [routes, country]);
  const sourceMinor = Math.round(Number(amount) * 100);

  const load = async () => {
    setLoading(true);
    try {
      const [caps, payees] = await Promise.all([API.get('/wallet/nuvion/international/capabilities'), API.get('/wallet/nuvion/international/beneficiaries')]);
      const available: Route[] = Array.isArray(caps.data?.data?.routes) ? caps.data.data.routes : [];
      setRoutes(available);
      setBeneficiaries(payees.data?.data || []);
      if (available.length) { setCountry(current => current || available[0].country); setCurrency(current => current || available[0].currency); }
    } catch (error) { toast.error(errorMessage(error, 'Could not load international transfer options.')); }
    finally { setLoading(false); }
  };

  useEffect(() => { void load(); }, []);
  useEffect(() => {
    if (!quote) return;
    const update = () => setRemaining(Math.max(0, Math.ceil((quote.expiresAt - Date.now()) / 1000)));
    update(); const timer = window.setInterval(update, 1000); return () => window.clearInterval(timer);
  }, [quote]);

  const addBeneficiary = async (event: React.FormEvent) => {
    event.preventDefault(); if (!route) return; setBusy(true);
    try {
      const { data } = await API.post('/wallet/nuvion/international/beneficiaries', {
        recipientName: form.recipientName, country: route.country, currency: route.currency,
        ...(form.accountNumber ? { accountNumber: form.accountNumber } : {}), ...(form.bankName ? { bankName: form.bankName } : {}),
        ...(form.sortCode ? { sortCode: form.sortCode } : {}), ...(form.iban ? { iban: form.iban } : {}),
        ...(form.routingNumber ? { routingNumber: form.routingNumber } : {}), ...(form.accountType ? { accountType: form.accountType } : {}),
        ...(['ach', 'wire', 'rtp'].includes(route.scheme) ? { bankAddress: { line1: form.line1, city: form.city, state: form.state, postalCode: form.postalCode, country: route.country } } : {}),
        password: form.password, ...(form.mfaCode ? { mfaCode: form.mfaCode } : {}), confirmOwnership: true,
      });
      if (data?.data?.status === 'active') { toast.success('Nuvion accepted the beneficiary routing details.'); setBeneficiaryId(data.data.id); }
      else toast.info('Beneficiary saved for review.');
      setAdding(false); setForm(blankBeneficiary); setQuote(null); await load();
    } catch (error) { toast.error(errorMessage(error, 'Could not save this beneficiary.')); }
    finally { setBusy(false); }
  };

  const getQuote = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setQuote(null); setTransfer(null);
    try {
      const { data } = await API.post('/wallet/nuvion/international/quotes', { beneficiaryId, amountMinor: sourceMinor });
      setQuote(data.data); setRemaining(data.data.validForSeconds || 0); setTransferRequestKey(crypto.randomUUID().replaceAll('-', ''));
    } catch (error) { toast.error(errorMessage(error, 'Could not get an FX quote.')); }
    finally { setBusy(false); }
  };

  const send = async (event: React.FormEvent) => {
    event.preventDefault(); if (!quote || remaining <= 0 || !quote.feeConfigured) return; setBusy(true);
    const requestKey = transferRequestKey || crypto.randomUUID().replaceAll('-', '');
    setTransferRequestKey(requestKey);
    try {
      const { data } = await API.post('/wallet/nuvion/international/transfers', { quoteId: quote.id, password: form.password, ...(form.mfaCode ? { mfaCode: form.mfaCode } : {}) }, { headers: { 'Idempotency-Key': requestKey } });
      setTransfer(data.data); toast.success('International transfer submitted.');
      setQuote(null); setTransferRequestKey(''); setForm(current => ({ ...current, password: '', mfaCode: '' }));
    } catch (error) { toast.error(errorMessage(error, 'Could not submit this transfer. Check status before trying again.')); }
    finally { setBusy(false); }
  };

  const refreshStatus = async () => {
    if (!transfer) return; setBusy(true);
    try { const { data } = await API.get(`/wallet/nuvion/international/transfers/${encodeURIComponent(transfer.id)}`); setTransfer(data.data); }
    catch (error) { toast.error(errorMessage(error, 'Could not refresh transfer status.')); }
    finally { setBusy(false); }
  };

  const downloadReceipt = async () => {
    if (!transfer?.transferId) return;
    try {
      const { data } = await API.get(`/wallet/nuvion/transactions/${encodeURIComponent(transfer.transferId)}/receipt`);
      const url = URL.createObjectURL(new Blob([JSON.stringify(data?.data, null, 2)], { type: 'application/json' }));
      const link = document.createElement('a'); link.href = url; link.download = `ura-international-receipt-${transfer.reference}.json`; link.click(); URL.revokeObjectURL(url);
    } catch (error) { toast.error(errorMessage(error, 'Could not download this receipt.')); }
  };

  if (loading) return <section className="rounded-2xl border border-gray-200 bg-white p-5 text-sm text-gray-500"><Loader2 className="mr-2 inline animate-spin" size={16} />Loading international transfer options…</section>;

  return <section className="space-y-4 rounded-2xl border border-gray-200 bg-white p-5">
    <header className="flex items-start justify-between gap-3"><div><h2 className="flex items-center gap-2 font-bold text-gray-900"><ArrowRightLeft size={17} /> International transfer</h2><p className="mt-1 text-xs text-gray-500">Convert funds from your NGN URA Wallet and pay a saved foreign bank beneficiary.</p></div><button type="button" onClick={() => void load()} className="rounded-lg border p-2 text-gray-600" aria-label="Refresh international options"><RefreshCw size={15} /></button></header>
    {!routes.length ? <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">International transfers are unavailable. URA enables each destination only after Nuvion corridor and commercial permission are confirmed.</p> : <>
      <div className="grid gap-3 sm:grid-cols-2"><label className="text-xs font-semibold text-gray-600">Destination country<select value={country} onChange={event => { const next = event.target.value; setCountry(next); setCurrency(routes.find(item => item.country === next)?.currency || ''); setQuote(null); setBeneficiaryId(''); }} className="mt-1 w-full rounded-xl border p-3">{countryOptions.map(item => <option key={item} value={item}>{item}</option>)}</select></label><label className="text-xs font-semibold text-gray-600">Destination currency<select value={currency} onChange={event => { setCurrency(event.target.value); setQuote(null); setBeneficiaryId(''); }} className="mt-1 w-full rounded-xl border p-3">{currencyOptions.map(item => <option key={item} value={item}>{item}</option>)}</select></label></div>
      <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-gray-500">Transfer route: {route?.scheme.toUpperCase()} · Fees are shown only when confirmed and configured.</p><button type="button" onClick={() => { setAdding(value => !value); setQuote(null); }} className="rounded-xl border px-3 py-2 text-xs font-bold">{adding ? 'Cancel beneficiary' : 'Add foreign beneficiary'}</button></div>
      {adding && route && <form onSubmit={addBeneficiary} className="grid gap-3 rounded-xl bg-gray-50 p-4 sm:grid-cols-2"><p className="text-xs text-gray-500 sm:col-span-2">Nuvion checks the bank routing format. It does not independently confirm account ownership; use details you control or are authorised to use.</p><label className="text-xs font-semibold">Recipient name<input required maxLength={180} value={form.recipientName} onChange={e => setForm({ ...form, recipientName: e.target.value })} className="mt-1 w-full rounded-lg border bg-white p-2.5" /></label>{route.scheme === 'sepa' ? <label className="text-xs font-semibold">IBAN<input required value={form.iban} onChange={e => setForm({ ...form, iban: e.target.value.toUpperCase() })} className="mt-1 w-full rounded-lg border bg-white p-2.5" /></label> : <label className="text-xs font-semibold">Account number<input required inputMode="numeric" value={form.accountNumber} onChange={e => setForm({ ...form, accountNumber: e.target.value.replace(/\s/g, '') })} className="mt-1 w-full rounded-lg border bg-white p-2.5" /></label>}{route.scheme === 'fps' && <label className="text-xs font-semibold">Sort code<input required value={form.sortCode} onChange={e => setForm({ ...form, sortCode: e.target.value })} className="mt-1 w-full rounded-lg border bg-white p-2.5" /></label>}{['ach', 'wire', 'rtp'].includes(route.scheme) && <><label className="text-xs font-semibold">Routing number<input required value={form.routingNumber} onChange={e => setForm({ ...form, routingNumber: e.target.value })} className="mt-1 w-full rounded-lg border bg-white p-2.5" /></label><label className="text-xs font-semibold">Account type<select value={form.accountType} onChange={e => setForm({ ...form, accountType: e.target.value })} className="mt-1 w-full rounded-lg border bg-white p-2.5"><option value="checking">Checking</option><option value="savings">Savings</option><option value="current">Current</option></select></label><label className="text-xs font-semibold">Bank address<input required value={form.line1} onChange={e => setForm({ ...form, line1: e.target.value })} className="mt-1 w-full rounded-lg border bg-white p-2.5" placeholder="Street address" /></label><label className="text-xs font-semibold">City<input required value={form.city} onChange={e => setForm({ ...form, city: e.target.value })} className="mt-1 w-full rounded-lg border bg-white p-2.5" /></label><label className="text-xs font-semibold">State<input required value={form.state} onChange={e => setForm({ ...form, state: e.target.value })} className="mt-1 w-full rounded-lg border bg-white p-2.5" /></label><label className="text-xs font-semibold">Postal code<input required value={form.postalCode} onChange={e => setForm({ ...form, postalCode: e.target.value })} className="mt-1 w-full rounded-lg border bg-white p-2.5" /></label></>}{!['sepa', 'fps', 'ach', 'wire', 'rtp'].includes(route.scheme) && <label className="text-xs font-semibold">Bank name<input value={form.bankName} onChange={e => setForm({ ...form, bankName: e.target.value })} className="mt-1 w-full rounded-lg border bg-white p-2.5" /></label>}<label className="text-xs font-semibold">Account password<input required type="password" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} className="mt-1 w-full rounded-lg border bg-white p-2.5" /></label><label className="text-xs font-semibold">Two-factor code (if enabled)<input value={form.mfaCode} onChange={e => setForm({ ...form, mfaCode: e.target.value })} className="mt-1 w-full rounded-lg border bg-white p-2.5" /></label><label className="flex items-center gap-2 text-xs text-gray-600 sm:col-span-2"><input type="checkbox" required /> I confirm I am authorised to use this beneficiary account.</label><button disabled={busy} className="rounded-xl bg-gray-900 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50 sm:col-span-2">{busy ? 'Saving…' : 'Save beneficiary'}</button></form>}
      {!adding && <form onSubmit={getQuote} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"><label className="text-xs font-semibold text-gray-600">Foreign beneficiary<select required value={beneficiaryId} onChange={e => { setBeneficiaryId(e.target.value); setQuote(null); }} className="mt-1 w-full rounded-xl border p-3"><option value="">Select beneficiary</option>{beneficiaries.filter(item => item.country === country && item.currency === currency && item.status === 'active').map(item => <option key={item.id} value={item.id}>{item.recipientName} · {item.bankName || item.currency} · •••• {item.accountNumberLast4 || '••••'}</option>)}</select></label><label className="text-xs font-semibold text-gray-600">Amount to send (NGN)<input required type="number" min="0.01" step="0.01" value={amount} onChange={e => { setAmount(e.target.value); setQuote(null); }} className="mt-1 w-full rounded-xl border p-3" /></label><button disabled={busy || !beneficiaryId || !Number.isSafeInteger(sourceMinor) || sourceMinor <= 0} className="rounded-xl bg-orange-600 px-4 py-3 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Getting quote…' : 'Get FX quote'}</button></form>}
      {!adding && !beneficiaries.some(item => item.country === country && item.currency === currency && item.status === 'active') && <p className="text-xs text-gray-500">Add a beneficiary for this destination to request a quote.</p>}
      {quote && <form onSubmit={send} className="space-y-3 rounded-xl border border-orange-200 bg-orange-50/60 p-4"><div className="grid gap-2 text-sm sm:grid-cols-2"><p className="flex justify-between gap-2"><span>Exchange rate</span><strong>1 NGN = {quote.exchangeRate.toFixed(6)} {quote.targetCurrency}</strong></p><p className="flex justify-between gap-2"><span>Recipient receives</span><strong>{money(quote.targetAmountMinor, quote.targetCurrency)}</strong></p><p className="flex justify-between gap-2"><span>Amount from wallet</span><strong>{money(quote.sourceAmountMinor, 'NGN')}</strong></p><p className="flex justify-between gap-2"><span>Transfer fee</span><strong>{quote.feeMinor === null ? 'Not confirmed' : money(quote.feeMinor, 'NGN')}</strong></p></div><p className="flex items-center gap-2 text-xs text-gray-600"><Clock3 size={14} /> Quote {remaining > 0 ? `expires in ${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, '0')}` : 'expired'}</p>{quote.feeMinor === null && <p className="text-xs text-amber-800">URA cannot submit this route until its provider-confirmed fee is configured.</p>}<label className="block text-xs font-semibold">Account password<input required type="password" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} className="mt-1 w-full rounded-lg border bg-white p-2.5" /></label><label className="block text-xs font-semibold">Two-factor code (if enabled)<input value={form.mfaCode} onChange={e => setForm({ ...form, mfaCode: e.target.value })} className="mt-1 w-full rounded-lg border bg-white p-2.5" /></label><button disabled={busy || remaining <= 0 || !quote.feeConfigured} className="w-full rounded-xl bg-orange-600 px-4 py-3 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Submitting…' : 'Authorise and send'}</button></form>}
      {transfer && <div className="rounded-xl border p-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-sm font-bold capitalize text-gray-900">Transfer {transfer.status}</p><p className="mt-1 text-xs text-gray-500">{transfer.reference} · {money(transfer.sourceAmountMinor, 'NGN')} → {money(transfer.targetAmountMinor, currency)}</p></div><div className="flex gap-2"><button type="button" disabled={busy} onClick={() => void refreshStatus()} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold"><RefreshCw size={14} /> Check status</button>{transfer.transferId && <button type="button" onClick={() => void downloadReceipt()} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold"><Download size={14} /> Receipt</button>}</div></div></div>}
    </>}
  </section>;
}
