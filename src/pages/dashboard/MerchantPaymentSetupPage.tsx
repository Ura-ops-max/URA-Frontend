import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CircleHelp, Loader2, WalletCards } from 'lucide-react';
import { merchantPaymentApi, type MerchantPaymentSetup } from '@/lib/public-checkout-api';

const statusLabel: Record<string, string> = {
  inactive: 'Inactive', setup_required: 'Setup required', under_review: 'Under review',
  active: 'Active', action_needed: 'Action needed', suspended: 'Suspended',
};

export default function MerchantPaymentSetupPage() {
  const [setup, setSetup] = useState<MerchantPaymentSetup | null>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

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
            <div className="rounded-xl bg-gray-50 p-4"><p className="text-sm font-bold">Receive sales to a bank account</p><p className="mt-1 text-xs text-gray-500">{statusLabel[store.flutterwave.status] || store.flutterwave.status}</p><p className="mt-2 text-sm text-gray-600">{store.flutterwave.nextAction}</p><p className="mt-3 text-xs text-gray-500">No bank details are collected here. This route stays off until secure verification and split settlement approval are complete.</p></div>
            <div className="rounded-xl bg-gray-50 p-4"><p className="text-sm font-bold">Activate a Nuvion wallet</p><p className="mt-1 text-xs text-gray-500">{statusLabel[store.nuvion.status] || store.nuvion.status}</p><p className="mt-2 text-sm text-gray-600">{store.nuvion.nextAction}</p><p className="mt-3 text-xs text-gray-500">This requires the legal merchant’s eligibility and provider approval. Existing accounts are not moved or merged.</p></div>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
            <div><p className="text-sm font-semibold">Reserve and pay at pickup</p><p className="text-xs text-gray-500">Creates an unpaid stock reservation. Staff records payment separately at collection.</p></div>
            <button disabled={busy === store.id} onClick={() => void togglePickup(store.id, !store.pickupReservationEnabled)} className="rounded-xl border px-4 py-2 text-sm font-semibold disabled:opacity-50">{busy === store.id ? <Loader2 size={16} className="animate-spin" /> : store.pickupReservationEnabled ? 'Turn off pickup' : 'Enable pickup'}</button>
          </div>
        </section>)}
        {!setup.stores.length && <p className="rounded-2xl border bg-white p-5 text-sm text-gray-600">Create or manage a store to configure its sales collection routes.</p>}
      </div>
      <p className="mt-5 flex gap-2 text-xs text-gray-500"><CircleHelp size={15} className="shrink-0" /> Provider onboarding and bank verification require an approved secure flow. No route is activated by changing these view settings.</p>
    </>}
  </main>;
}
