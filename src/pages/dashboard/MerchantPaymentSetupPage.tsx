import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Building2, CheckCircle2, CreditCard, Landmark, Loader2, Wallet } from 'lucide-react';
import { merchantPaymentApi, type MerchantPaymentSetup } from '@/lib/public-checkout-api';
import WalletOnboardingPanel from '@/components/wallets/WalletOnboardingPanel';
import MerchantFinancialContextPanel from '@/components/wallets/MerchantFinancialContextPanel';

type Choice = 'wallet' | 'bank' | 'company' | 'later';
const choices: { id: Choice; title: string; detail: string; icon: typeof Wallet }[] = [
  { id: 'wallet', title: 'Use my URA Wallet', detail: 'Set up a personal wallet and, if eligible, receive sales for your store.', icon: Wallet },
  { id: 'bank', title: 'Connect my bank account', detail: 'Send store payments to your existing Nigerian bank account.', icon: Landmark },
  { id: 'company', title: 'Set up a registered company wallet', detail: 'Start separate verification for an incorporated company.', icon: Building2 },
  { id: 'later', title: 'Set up later', detail: 'Keep your storefront open and return to payment setup anytime.', icon: CreditCard },
];

export default function MerchantPaymentSetupPage() {
  const [setup, setSetup] = useState<MerchantPaymentSetup | null>(null);
  const [pageLoading, setPageLoading] = useState(true);
  const [choice, setChoice] = useState<Choice | null>(null);
  const [storeId, setStoreId] = useState('');
  const [banks, setBanks] = useState<{ code: string; name: string }[]>([]);
  const [banksLoading, setBanksLoading] = useState(false);
  const [banksError, setBanksError] = useState('');
  const [bankFormOpen, setBankFormOpen] = useState(false);
  const [bankCode, setBankCode] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [resolvedName, setResolvedName] = useState('');
  const [confirmAuthorized, setConfirmAuthorized] = useState(false);
  const [confirmChange, setConfirmChange] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const refresh = async () => {
    setPageLoading(true); setError('');
    try {
      const result = await merchantPaymentApi.setup();
      setSetup(result);
      setStoreId(current => result.stores.some(store => store.id === current) ? current : result.stores[0]?.id || '');
    } catch (requestError: any) {
      setError(requestError?.code === 'ECONNABORTED' ? 'Payment setup took too long to load. Check your connection and retry.' : 'Could not load payment setup. Please retry.');
    } finally { setPageLoading(false); }
  };
  useEffect(() => { void refresh(); }, []);

  const selectedStore = setup?.stores.find(store => store.id === storeId);
  const loadBanks = async () => {
    setBanksLoading(true); setBanksError('');
    try {
      const result = await merchantPaymentApi.banks();
      setBanks(result.banks || []);
      setBankCode(result.banks?.[0]?.code || '');
      if (!result.banks?.length) setBanksError('No Nigerian banks are available right now. Please retry shortly.');
    } catch (requestError: any) {
      setBanksError(requestError?.code === 'ECONNABORTED' ? 'Loading banks timed out. Check your connection and retry.' : requestError?.response?.data?.message || 'Could not load banks. Please retry.');
      setBanks([]);
    } finally { setBanksLoading(false); }
  };
  const openBankSetup = () => {
    setBankFormOpen(true); setResolvedName(''); setAccountNumber(''); setConfirmAuthorized(false); setConfirmChange(false);
    if (!banks.length) void loadBanks();
  };
  const resolveBank = async () => {
    if (!selectedStore || accountNumber.length !== 10 || !bankCode) return;
    setBusy(true); setError(''); setResolvedName('');
    try { const result = await merchantPaymentApi.resolveBank(selectedStore.id, bankCode, accountNumber); setResolvedName(result.accountName); }
    catch (requestError: any) { setError(requestError?.response?.data?.message || (requestError?.code === 'ECONNABORTED' ? 'Account lookup timed out. Please retry.' : 'Could not verify this account. Check the bank and account number.')); }
    finally { setBusy(false); }
  };
  const connectBank = async () => {
    if (!selectedStore || !resolvedName) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await merchantPaymentApi.connectBank(selectedStore.id, { bankCode, accountNumber, accountNameConfirmation: resolvedName, confirmAuthorized: true, ...(confirmChange ? { confirmDestinationChange: true } : {}) });
      setNotice('Your bank details were submitted. The destination will be available after review.');
      setBankFormOpen(false); setResolvedName(''); setAccountNumber(''); await refresh();
    } catch (requestError: any) { setError(requestError?.response?.data?.message || 'Could not submit this bank account. Please retry.'); }
    finally { setBusy(false); }
  };

  const storeSelector = <label className="block text-sm font-semibold text-gray-700">Store<select value={storeId} onChange={event => { setStoreId(event.target.value); setBankFormOpen(false); setError(''); setNotice(''); }} className="mt-1 h-11 w-full rounded-xl border border-gray-200 bg-white px-3">{setup?.stores.map(store => <option value={store.id} key={store.id}>{store.name}</option>)}</select></label>;
  const bankStatus = selectedStore?.flutterwave.status;
  const canChangeBank = ['active', 'suspended', 'action_needed'].includes(bankStatus || '');
  return <main className="mx-auto max-w-4xl px-4 py-8">
    <Link to="/dashboard" className="inline-flex items-center gap-2 text-sm text-gray-500"><ArrowLeft size={16} /> Dashboard</Link>
    <header className="mt-5"><h1 className="text-2xl font-black text-gray-900">Set up how you get paid</h1><p className="mt-1 text-sm text-gray-600">Choose how you want to receive money for your business. You can add another option later.</p></header>
    {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {notice && <p role="status" className="mt-4 rounded-xl bg-green-50 p-3 text-sm text-green-800">{notice}</p>}
    {pageLoading ? <div className="flex min-h-40 items-center justify-center gap-2 text-sm text-gray-500"><Loader2 size={18} className="animate-spin" /> Loading payment setup…</div> : !setup ? <button onClick={() => void refresh()} className="mt-5 rounded-xl bg-gray-900 px-4 py-2 text-sm font-bold text-white">Retry loading</button> : <>
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        {choices.map(({ id, title, detail, icon: Icon }) => <button key={id} type="button" onClick={() => { setChoice(id); setError(''); setNotice(''); }} className={`rounded-2xl border p-4 text-left transition hover:border-orange-400 hover:bg-orange-50/40 ${choice === id ? 'border-orange-500 bg-orange-50/60 ring-1 ring-orange-300' : 'border-gray-200 bg-white'}`}>
          <span className="flex items-start gap-3"><Icon size={20} className="mt-0.5 shrink-0 text-orange-700" /><span><strong className="block text-sm text-gray-900">{title}</strong><span className="mt-1 block text-xs leading-5 text-gray-600">{detail}</span></span></span>
        </button>)}
      </div>

      {choice && choice !== 'later' && setup.stores.length > 0 && <section className="mt-5 rounded-2xl border border-gray-200 bg-white p-5">
        <h2 className="text-sm font-bold text-gray-900">Choose a store</h2><div className="mt-3">{storeSelector}</div>
        {selectedStore && choice === 'wallet' && <div className="mt-5 space-y-4"><WalletOnboardingPanel /><MerchantFinancialContextPanel businessId={selectedStore.id} mode="individual" /></div>}
        {selectedStore && choice === 'company' && <div className="mt-5"><MerchantFinancialContextPanel businessId={selectedStore.id} mode="company" /></div>}
        {selectedStore && choice === 'bank' && <div className="mt-5 rounded-xl bg-gray-50 p-4">
          <h3 className="text-sm font-bold text-gray-900">Connect your Nigerian bank account</h3>
          {selectedStore.flutterwave.bankName && selectedStore.flutterwave.accountNumberLast4 && <p className="mt-2 inline-flex items-center gap-2 text-sm font-semibold text-gray-800"><CheckCircle2 size={17} className={bankStatus === 'active' ? 'text-green-600' : 'text-amber-600'} />{selectedStore.flutterwave.bankName} ···· {selectedStore.flutterwave.accountNumberLast4}</p>}
          <p className="mt-2 text-sm text-gray-600">{bankStatus === 'active' ? 'Connected. Eligible payments can settle to this bank account.' : bankStatus === 'under_review' ? 'Your bank details are under review. Payments will not be sent here until approval.' : bankStatus === 'suspended' ? 'This bank destination is suspended. Contact support before reconnecting.' : 'We resolve the account name and ask you to confirm you are authorised to connect it.'}</p>
          {bankStatus === 'setup_in_progress' && <p className="mt-3 text-sm text-amber-700">Connection is being processed. Refresh this page to check the status.</p>}
          {bankStatus === 'under_review' && <p className="mt-3 text-xs text-amber-800">Pending approval</p>}
          {canChangeBank && !bankFormOpen && <button onClick={openBankSetup} className="mt-4 rounded-xl border border-gray-300 bg-white px-4 py-2 text-sm font-semibold">Change bank account</button>}
          {!['active', 'under_review', 'setup_in_progress', 'suspended'].includes(bankStatus || '') && !bankFormOpen && <button onClick={openBankSetup} className="mt-4 rounded-xl bg-orange-600 px-4 py-2 text-sm font-bold text-white">Connect bank account</button>}
          {bankFormOpen && <div className="mt-4 space-y-3 border-t border-gray-200 pt-4">
            {banksLoading ? <div className="flex items-center gap-2 py-4 text-sm text-gray-600"><Loader2 size={16} className="animate-spin" /> Loading Nigerian banks…</div> : banksError ? <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800"><p>{banksError}</p><button onClick={() => void loadBanks()} className="mt-2 font-bold underline">Retry loading banks</button></div> : <>
              <label className="block text-xs font-semibold text-gray-700">Bank<select value={bankCode} onChange={event => { setBankCode(event.target.value); setResolvedName(''); }} className="mt-1 h-11 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm"><option value="">Select a bank</option>{banks.map(bank => <option key={bank.code} value={bank.code}>{bank.name}</option>)}</select></label>
              <label className="block text-xs font-semibold text-gray-700">Account number<input aria-label="Account number" value={accountNumber} onChange={event => { setAccountNumber(event.target.value.replace(/\D/g, '').slice(0, 10)); setResolvedName(''); }} inputMode="numeric" autoComplete="off" maxLength={10} className="mt-1 h-11 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm" placeholder="10 digit account number" /></label>
              {accountNumber.length > 0 && accountNumber.length !== 10 && <p className="text-xs text-red-700">Enter all 10 digits of the account number.</p>}
              <button disabled={busy || accountNumber.length !== 10 || !bankCode} onClick={() => void resolveBank()} className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-semibold disabled:opacity-50">{busy ? 'Checking account…' : 'Resolve account name'}</button>
              {resolvedName && <><p className="rounded-lg border border-gray-200 bg-white p-3 text-sm"><span className="text-gray-500">Account name: </span><strong>{resolvedName}</strong></p><label className="flex items-start gap-2 text-xs text-gray-600"><input type="checkbox" checked={confirmAuthorized} onChange={event => setConfirmAuthorized(event.target.checked)} />I confirm that I am authorised to connect this bank account for this store.</label>{canChangeBank && <label className="flex items-start gap-2 text-xs text-gray-600"><input type="checkbox" checked={confirmChange} onChange={event => setConfirmChange(event.target.checked)} />I authorise changing the store’s current settlement destination. The new destination will be reviewed.</label>}<button disabled={busy || !confirmAuthorized || (canChangeBank && !confirmChange)} onClick={() => void connectBank()} className="w-full rounded-lg bg-orange-600 px-3 py-2 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Submitting…' : 'Confirm bank account'}</button><p className="text-xs leading-5 text-gray-500">URA stores the bank name and last four digits. The full account number is sent to Flutterwave for setup and is not saved in URA.</p></>}
            </>}
          </div>}
        </div>}
      </section>}
      {choice === 'later' && <p className="mt-5 rounded-2xl border border-gray-200 bg-white p-5 text-sm text-gray-600">Your storefront stays available. Customers can send a purchase request while you finish payment setup. You can return here whenever you’re ready.</p>}
      {choice && !setup.stores.length && choice !== 'later' && <p className="mt-5 rounded-2xl border border-gray-200 bg-white p-5 text-sm text-gray-600">Create a store first, then return here to choose how it receives sales.</p>}
    </>}
  </main>;
}
