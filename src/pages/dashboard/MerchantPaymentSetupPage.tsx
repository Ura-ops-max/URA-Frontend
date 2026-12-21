import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CircleHelp, Loader2, WalletCards } from 'lucide-react';
import { merchantPaymentApi, type MerchantPaymentSetup } from '@/lib/public-checkout-api';

const statusLabel: Record<string, string> = {
  inactive: 'Inactive', setup_required: 'Setup required', setup_in_progress: 'Connecting', under_review: 'Under review',
  active: 'Active', action_needed: 'Action needed', suspended: 'Suspended',
};

export default function MerchantPaymentSetupPage() {
  const [setup, setSetup] = useState<MerchantPaymentSetup | null>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [bankFormStore, setBankFormStore] = useState<string | null>(null);
  const [banks, setBanks] = useState<{ code: string; name: string }[]>([]);
  const [bankCode, setBankCode] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [resolvedName, setResolvedName] = useState('');
  const [confirmAuthorized, setConfirmAuthorized] = useState(false);

  const refresh = async () => {
    setError('');
    try { setSetup(await merchantPaymentApi.setup()); }
    catch { setError('Could not load payment setup. Please try again.'); }
  };
  useEffect(() => { void refresh(); }, []);

  const togglePickup = async (storeId: string, enabled: boolean) => {
    setBusy(storeId);
    try {
      await merchantPaymentApi.setPickupReservations(storeId, enabled);
      await refresh();
    } catch { setError('Could not update pickup availability.'); }
    finally { setBusy(''); }
  };

  const openBankForm = async (storeId: string) => {
    setError('');
    setBusy(storeId);
    try {
      const result = await merchantPaymentApi.banks();
      setBanks(result.banks);
      setBankCode(result.banks[0]?.code || '');
      setAccountNumber('');
      setResolvedName('');
      setConfirmAuthorized(false);
      setBankFormStore(storeId);
    } catch (requestError: any) {
      setError(requestError?.response?.data?.message || 'Bank connection is not enabled in this environment yet.');
    } finally { setBusy(''); }
  };

  const resolveBank = async (storeId: string) => {
    setBusy(storeId);
    setError('');
    setResolvedName('');
    try {
      const result = await merchantPaymentApi.resolveBank(storeId, bankCode, accountNumber);
      setResolvedName(result.accountName);
    } catch (requestError: any) {
      setError(requestError?.response?.data?.message || 'Could not resolve that bank account. Check the details and retry.');
    } finally { setBusy(''); }
  };

  const connectBank = async (storeId: string) => {
    setBusy(storeId);
    setError('');
    try {
      await merchantPaymentApi.connectBank(storeId, {
        bankCode, accountNumber, accountNameConfirmation: resolvedName, confirmAuthorized: true,
      });
      setBankFormStore(null);
      setAccountNumber('');
      setResolvedName('');
      await refresh();
    } catch (requestError: any) {
      setError(requestError?.response?.data?.message || 'Could not submit this bank account for review.');
    } finally { setBusy(''); }
  };

  return <main className="mx-auto max-w-4xl px-4 py-8">
    <Link to="/dashboard" className="inline-flex items-center gap-2 text-sm text-gray-500"><ArrowLeft size={16} /> Dashboard</Link>
    <header className="mt-5"><h1 className="text-2xl font-black text-gray-900">Set up how you get paid</h1><p className="mt-1 text-sm text-gray-500">Store access, collection approval and your personal wallet are separate. Switching business views never changes who owns funds.</p></header>
    {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {!setup ? <div className="py-12 text-center text-sm text-gray-500">Loading setup…</div> : <>
      <section className="mt-5 rounded-2xl border bg-white p-5">
        <div className="flex items-center gap-3"><WalletCards className="text-orange-600" /><div><h2 className="font-bold">Your URA wallet profile</h2><p className="text-sm text-gray-500">{setup.wallet.currency} · {statusLabel[setup.wallet.status] || setup.wallet.status}</p></div></div>
        <p className="mt-3 text-sm text-gray-600">This profile belongs to your URA login. It does not create a Nuvion account or a second balance.</p>
      </section>
      <div className="mt-5 grid gap-4">
        {setup.stores.map((store) => <section key={store.id} className="rounded-2xl border bg-white p-5">
          <h2 className="text-lg font-bold">{store.name}</h2>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <div className="rounded-xl bg-gray-50 p-4">
              <p className="text-sm font-bold">Receive sales to your bank account</p>
              <p className="mt-1 text-xs text-gray-500">{statusLabel[store.flutterwave.status] || store.flutterwave.status}</p>
              <p className="mt-2 text-sm text-gray-600">{store.flutterwave.nextAction}</p>
              {store.flutterwave.bankName && store.flutterwave.accountNumberLast4 && <p className="mt-2 text-sm font-medium">{store.flutterwave.bankName} ···· {store.flutterwave.accountNumberLast4}</p>}
              {store.flutterwave.status === 'under_review' && <p className="mt-3 text-xs text-amber-700">This bank account will not receive checkout payments until URA confirms the seller and settlement setup.</p>}
              {['setup_required', 'action_needed'].includes(store.flutterwave.status) && <button disabled={busy === store.id} onClick={() => void openBankForm(store.id)} className="mt-3 rounded-lg bg-gray-900 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{busy === store.id ? 'Loading banks…' : 'Connect bank account'}</button>}
              {bankFormStore === store.id && <div className="mt-4 space-y-3 border-t border-gray-200 pt-4">
                <label className="block text-xs font-semibold text-gray-700">Bank<select value={bankCode} onChange={(event) => { setBankCode(event.target.value); setResolvedName(''); }} className="mt-1 h-10 w-full rounded-lg border bg-white px-3 text-sm">{banks.map((bank) => <option value={bank.code} key={bank.code}>{bank.name}</option>)}</select></label>
                <label className="block text-xs font-semibold text-gray-700">Account number<input value={accountNumber} onChange={(event) => { setAccountNumber(event.target.value.replace(/\D/g, '').slice(0, 10)); setResolvedName(''); }} inputMode="numeric" autoComplete="off" maxLength={10} className="mt-1 h-10 w-full rounded-lg border bg-white px-3 text-sm" placeholder="10 digit account number" /></label>
                <button disabled={busy === store.id || accountNumber.length !== 10 || !bankCode} onClick={() => void resolveBank(store.id)} className="rounded-lg border px-3 py-2 text-xs font-semibold disabled:opacity-50">{busy === store.id ? 'Checking account…' : 'Resolve account name'}</button>
                {resolvedName && <><p className="rounded-lg bg-white p-3 text-sm"><span className="text-gray-500">Account name: </span><strong>{resolvedName}</strong></p><label className="flex gap-2 text-xs text-gray-600"><input type="checkbox" checked={confirmAuthorized} onChange={(event) => setConfirmAuthorized(event.target.checked)} />I confirm I’m authorised to connect this account for this store.</label><button disabled={busy === store.id || !confirmAuthorized} onClick={() => void connectBank(store.id)} className="w-full rounded-lg bg-orange-600 px-3 py-2 text-sm font-bold text-white disabled:opacity-50">{busy === store.id ? 'Submitting…' : 'Confirm and submit for review'}</button><p className="text-[11px] leading-4 text-gray-500">URA sends the account details to Flutterwave to create the subaccount. The full account number is not saved in URA. Name resolution alone does not activate payments.</p></>}
              </div>}
            </div>
            <div className="rounded-xl bg-gray-50 p-4"><p className="text-sm font-bold">URA wallet and Nuvion</p><p className="mt-1 text-xs text-gray-500">{statusLabel[store.nuvion.status] || store.nuvion.status}</p><p className="mt-2 text-sm text-gray-600">{store.nuvion.nextAction}</p><p className="mt-3 text-xs text-gray-500">Wallet activation and Nuvion sales collection are not enabled here. This status does not make the store payable by Nuvion. Provider eligibility, required verification and order reference matching must be confirmed first.</p></div>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
            <div><p className="text-sm font-semibold">Reserve and pay at pickup</p><p className="text-xs text-gray-500">Creates an unpaid stock reservation. Staff records payment separately at collection.</p></div>
            <button disabled={busy === store.id} onClick={() => void togglePickup(store.id, !store.pickupReservationEnabled)} className="rounded-xl border px-4 py-2 text-sm font-semibold disabled:opacity-50">{busy === store.id ? <Loader2 size={16} className="animate-spin" /> : store.pickupReservationEnabled ? 'Turn off pickup' : 'Enable pickup'}</button>
          </div>
        </section>)}
        {!setup.stores.length && <p className="rounded-2xl border bg-white p-5 text-sm text-gray-600">Create or manage a store to configure its sales collection routes.</p>}
      </div>
      <p className="mt-5 flex gap-2 text-xs text-gray-500"><CircleHelp size={15} className="shrink-0" /> Nuvion wallet setup and Flutterwave bank settlement are independent. A bank account is reviewed before it can receive marketplace splits.</p>
    </>}
  </main>;
}
