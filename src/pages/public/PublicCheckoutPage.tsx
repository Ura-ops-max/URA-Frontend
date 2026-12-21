import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CreditCard, Loader2, MapPin, ShieldCheck, ShoppingBag } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { usePublicBusiness } from '@/hooks/api/use-public-business';
import { useAuthContext } from '@/context/auth-provider';
import { useCartContext } from '@/context/cart-provider';
import { publicCheckoutApi, type PublicCheckoutCapabilities, type PublicOrderResponse } from '@/lib/public-checkout-api';
import { readPublicCart } from '@/lib/public-cart';
import { clearGuestStoreOrder, getGuestOrderAccess, getGuestStoreOrder, saveGuestOrderAccess, saveGuestStoreOrder } from '@/lib/guest-access';

const formatNGN = (kobo: number) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN' }).format(kobo / 100);

export default function PublicCheckoutPage() {
  const { businessSlug = '' } = useParams<{ businessSlug: string }>();
  const { data: storeData, isLoading: storeLoading } = usePublicBusiness(businessSlug);
  const { isAuthenticated, user } = useAuthContext();
  const { cart } = useCartContext();
  const [items, setItems] = useState(() => readPublicCart(businessSlug));
  const [capabilities, setCapabilities] = useState<PublicCheckoutCapabilities['methods'] | null>(null);
  const [capabilityError, setCapabilityError] = useState(false);
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [deliveryMethod, setDeliveryMethod] = useState<'pickup' | 'delivery'>('pickup');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [address, setAddress] = useState('');
  const [order, setOrder] = useState<PublicOrderResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reservationCancelled, setReservationCancelled] = useState(false);
  const orderKey = useRef(crypto.randomUUID());
  const attemptKey = useRef(crypto.randomUUID());

  useEffect(() => {
    setItems(readPublicCart(businessSlug));
    setCapabilities(null);
    setCapabilityError(false);
    setOrder(null);
    setError('');
    setReservationCancelled(false);
    setPhone('');
    setEmail('');
    orderKey.current = crypto.randomUUID();
    attemptKey.current = crypto.randomUUID();
    let cancelled = false;
    publicCheckoutApi.capabilities(businessSlug)
      .then((result) => { if (!cancelled) setCapabilities(result.methods); })
      .catch(() => { if (!cancelled) setCapabilityError(true); });
    const savedOrderId = getGuestStoreOrder(businessSlug);
    const savedCredential = savedOrderId ? getGuestOrderAccess(savedOrderId) : null;
    if (savedOrderId && savedCredential) {
      publicCheckoutApi.status(savedOrderId, savedCredential)
        .then(({ order: saved }) => {
          if (cancelled) return;
          setOrder({
            success: true,
            order: { id: saved.id, orderNumber: saved.orderNumber, totalKobo: saved.totalKobo, currency: 'NGN', pickupReservationExpiresAt: saved.pickupReservationExpiresAt || undefined, pickupReservationStatus: saved.pickupReservationStatus || undefined },
            accessCredential: savedCredential,
            accessExpiresAt: '',
            checkoutType: saved.checkoutType,
            paymentStatus: saved.paymentStatus,
            purchaseRequestStatus: saved.purchaseRequestStatus,
          });
          setReservationCancelled(saved.pickupReservationStatus === 'cancelled' || saved.pickupReservationStatus === 'expired');
          setDeliveryMethod(saved.deliveryMethod);
        })
        .catch(() => clearGuestStoreOrder(businessSlug));
    }
    return () => { cancelled = true; };
  }, [businessSlug]);

  const storeId = String(storeData?.business?._id || '');
  const savedPhone = user?.phone || '';
  const savedEmail = user?.email || '';
  useEffect(() => {
    if (!isAuthenticated || !storeId) return;
    const storeItems = (cart?.items || []).filter((line: any) => {
      const product = line?.product;
      const ownerId = product?.business?._id || product?.business;
      return product && String(ownerId || '') === storeId;
    }).map((line: any) => ({
      productId: String(line.product._id),
      name: String(line.product.name || 'Product'),
      price: Number(line.product.price) || 0,
      image: String(line.product.media?.[0] || ''),
      quantity: Number(line.quantity) || 1,
    }));
    setItems(storeItems);
  }, [isAuthenticated, cart?.items, storeId]);

  useEffect(() => {
    if (!isAuthenticated || !user?._id) return;
    setPhone((current) => current || String(savedPhone));
    setEmail((current) => current || String(savedEmail));
  }, [isAuthenticated, user?._id, savedPhone, savedEmail]);

  const business = storeData?.business;
  const estimateKobo = items.reduce((sum, item) => sum + Math.round(item.price * 100) * item.quantity, 0);
  const hasItems = items.length > 0;

  const createOrder = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (!hasItems) return setError('Your cart is empty.');
    if (!capabilities?.canCheckout && !capabilities?.purchaseRequest) return setError('This store is not accepting orders through URA right now.');
    if (!capabilities.card && !capabilities.purchaseRequest && (!capabilities.pickupReservation || deliveryMethod !== 'pickup')) {
      return setError('This store can only accept unpaid reservations for pickup right now.');
    }
    if (capabilities.card && !email.trim()) return setError('Enter an email address for hosted card checkout.');
    if (deliveryMethod === 'delivery' && (!city.trim() || !state.trim() || !address.trim())) {
      return setError('Enter the full delivery address, city and state.');
    }
    setBusy(true);
    try {
      const created = await publicCheckoutApi.createOrder(businessSlug, {
        items: items.map((item) => ({ productId: item.productId, quantity: item.quantity })),
        customer: { phone: phone.trim(), ...(email.trim() ? { email: email.trim() } : {}) },
        fulfilment: {
          method: deliveryMethod,
          ...(deliveryMethod === 'delivery' ? { address: { city: city.trim(), state: state.trim(), fullAddress: address.trim() } } : {}),
        },
      }, orderKey.current);
      saveGuestOrderAccess(created.order.id, created.accessCredential);
      saveGuestStoreOrder(businessSlug, created.order.id);
      setOrder(created);
    } catch (requestError: any) {
      setError(requestError?.response?.data?.message || 'Could not create the order. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const refreshPurchaseRequest = async () => {
    if (!order) return;
    setBusy(true);
    setError('');
    try {
      const [capabilityResult, statusResult] = await Promise.all([
        publicCheckoutApi.capabilities(businessSlug),
        publicCheckoutApi.status(order.order.id, order.accessCredential),
      ]);
      setCapabilities(capabilityResult.methods);
      setOrder((current) => current ? { ...current, purchaseRequestStatus: statusResult.order.purchaseRequestStatus } : current);
    } catch {
      setError('Could not refresh this request. Please try again.');
    } finally { setBusy(false); }
  };

  const payByCard = async () => {
    if (!order) return;
    setBusy(true);
    setError('');
    try {
      const result = await publicCheckoutApi.createPaymentAttempt(order.order.id, order.accessCredential, 'card', attemptKey.current);
      if (!result.attempt.checkoutUrl) throw new Error('The hosted checkout link is not available yet.');
      const checkoutUrl = new URL(result.attempt.checkoutUrl);
      if (checkoutUrl.protocol !== 'https:' || checkoutUrl.hostname !== 'checkout.flutterwave.com') {
        throw new Error('The payment service returned an invalid checkout link.');
      }
      window.location.assign(checkoutUrl.toString());
    } catch (requestError: any) {
      setError(requestError?.response?.data?.message || requestError?.message || 'Could not start card checkout.');
      setBusy(false);
      attemptKey.current = crypto.randomUUID();
    }
  };

  const cancelReservation = async () => {
    if (!order) return;
    setBusy(true);
    try {
      await publicCheckoutApi.cancelReservation(order.order.id, order.accessCredential);
      setReservationCancelled(true);
      setError('Reservation cancelled. The store has released the held stock.');
    } catch (requestError: any) {
      setError(requestError?.response?.data?.message || 'Could not cancel this reservation.');
    } finally { setBusy(false); }
  };

  if (storeLoading) return <div className="mx-auto max-w-xl px-4 py-20 text-center text-gray-500">Loading checkout…</div>;
  if (!business) return <div className="mx-auto max-w-xl px-4 py-20 text-center"><h1 className="text-xl font-bold">Store not found</h1><Link to="/" className="mt-4 inline-block text-orange-600">Return to URA</Link></div>;

  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:py-12">
      <Link to={`/${businessSlug}`} className="inline-flex items-center gap-2 text-sm font-semibold text-gray-500 hover:text-gray-900"><ArrowLeft size={16} /> Back to {business.businessName}</Link>
      <header className="mt-6 flex items-center gap-3">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-100 text-orange-600"><ShoppingBag size={23} /></div>
        <div><h1 className="text-2xl font-black text-gray-900">Checkout</h1><p className="text-sm text-gray-500">Order from {business.businessName}</p></div>
      </header>

      <section className="mt-6 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
        <h2 className="font-bold text-gray-900">Your items</h2>
        {items.length ? <div className="mt-3 divide-y divide-gray-100">{items.map((item) => (
          <div key={item.productId} className="flex justify-between gap-4 py-3 text-sm"><span className="text-gray-700">{item.quantity} × {item.name}</span><span className="font-semibold">{formatNGN(Math.round(item.price * 100) * item.quantity)}</span></div>
        ))}</div> : <p className="mt-3 text-sm text-gray-500">Your cart is empty.</p>}
        <div className="mt-3 flex justify-between border-t border-gray-100 pt-4 text-sm"><span className="text-gray-500">Estimated subtotal</span><span className="font-bold">{formatNGN(estimateKobo)}</span></div>
        <p className="mt-2 text-xs text-gray-400">The server checks current prices, stock, delivery and disclosed charges before payment.</p>
      </section>

      {order ? (
        <section className="mt-5 rounded-2xl border border-orange-100 bg-orange-50 p-5">
          <h2 className="font-bold text-gray-900">Review your total</h2>
          <p className="mt-2 text-3xl font-black text-gray-900">{formatNGN(order.order.totalKobo)}</p>
          <p className="mt-1 text-sm text-gray-600">Order {order.order.orderNumber} · {deliveryMethod === 'pickup' ? 'Pickup' : 'Delivery'}</p>
          <div className="mt-3 space-y-1 border-t border-orange-100 pt-3 text-sm">
            <div className="flex justify-between"><span className="text-gray-600">Items</span><span>{formatNGN(order.order.itemsTotalKobo ?? estimateKobo)}</span></div>
            <div className="flex justify-between"><span className="text-gray-600">Delivery</span><span>{formatNGN(order.order.deliveryKobo ?? 0)}</span></div>
            {(order.order.platformFeeKobo || 0) > 0 && <div className="flex justify-between"><span className="text-gray-600">Disclosed service charge</span><span>{formatNGN(order.order.platformFeeKobo || 0)}</span></div>}
            <div className="flex justify-between border-t border-orange-100 pt-2 font-bold"><span>Total</span><span>{formatNGN(order.order.totalKobo)}</span></div>
          </div>
          {order.checkoutType === 'purchase_request' ? (
            <div className="mt-4 rounded-xl border border-blue-200 bg-white p-4 text-sm text-blue-900">
              <p className="font-bold">{order.purchaseRequestStatus === 'ready_to_pay' ? 'Payment is now available' : 'Purchase request sent'}</p>
              <p className="mt-1">{order.purchaseRequestStatus === 'ready_to_pay' ? 'A payment route is available. Check current store options before paying.' : 'The store has received your request. No payment was taken and stock is not reserved.'}</p>
              {order.purchaseRequestStatus === 'ready_to_pay' && capabilities?.card && <Button disabled={busy} onClick={() => void payByCard()} className="mt-3 h-11 w-full rounded-xl bg-gray-900 font-bold hover:bg-black"><CreditCard className="mr-2 h-4 w-4" />Pay securely by card</Button>}
              <Button variant="outline" disabled={busy} onClick={() => void refreshPurchaseRequest()} className="mt-3 w-full">{busy ? 'Checking…' : 'Check payment availability'}</Button>
              {business.contact?.whatsapp && <a className="mt-3 block text-center font-semibold text-green-700 underline" href={`https://wa.me/${String(business.contact.whatsapp).replace(/\D/g, '')}?text=${encodeURIComponent(`Hi ${business.businessName}, I sent purchase request ${order.order.orderNumber}. Can you confirm availability?`)}`} target="_blank" rel="noreferrer">Message the store on WhatsApp</a>}
            </div>
          ) : order.checkoutType === 'pickup_reservation' ? (
            <div className="mt-4 rounded-xl border border-amber-200 bg-white p-4 text-sm text-amber-900">
              <p className="font-bold">{reservationCancelled ? 'Reservation cancelled' : 'Reservation placed · payment not received'}</p>
              <p className="mt-1">{reservationCancelled ? 'No payment was recorded. You may return to the store to shop again.' : `Pay at ${business.businessName} when you collect your order. This is not a payment receipt.`}</p>
              {order.order.pickupReservationExpiresAt && <p className="mt-2 text-xs text-amber-700">Reservation expires {new Date(order.order.pickupReservationExpiresAt).toLocaleString()}.</p>}
              {!reservationCancelled && <Button variant="outline" disabled={busy} onClick={() => void cancelReservation()} className="mt-3">Cancel reservation</Button>}
            </div>
          ) : <div className="mt-4 grid gap-2">
            {capabilities?.card && <Button disabled={busy} onClick={() => void payByCard()} className="h-12 rounded-xl bg-gray-900 font-bold hover:bg-black"><CreditCard className="mr-2 h-4 w-4" />{busy ? 'Opening secure checkout…' : 'Pay by card'}</Button>}
            <p className="flex items-center justify-center gap-2 text-xs text-gray-500"><ShieldCheck size={14} /> Card details stay on Flutterwave’s hosted page.</p>
          </div>}
        </section>
      ) : (
        <form onSubmit={(event) => void createOrder(event)} className="mt-5 space-y-5 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <section>
            <h2 className="font-bold text-gray-900">Contact</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-medium text-gray-700">Phone number<Input required value={phone} onChange={(event) => setPhone(event.target.value)} type="tel" autoComplete="tel" placeholder="080…" className="mt-1 h-11" /></label>
              <label className="text-sm font-medium text-gray-700">Email for card checkout<Input required={Boolean(capabilities?.card)} value={email} onChange={(event) => setEmail(event.target.value)} type="email" autoComplete="email" placeholder="you@example.com" className="mt-1 h-11" /></label>
            </div>
          </section>
          <section>
            <h2 className="font-bold text-gray-900">Fulfilment</h2>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {(['pickup', 'delivery'] as const).map((method) => {
                const unavailable = method === 'delivery' && !capabilities?.card && !capabilities?.purchaseRequest;
                return <button key={method} type="button" disabled={unavailable} onClick={() => setDeliveryMethod(method)} className={`rounded-xl border px-4 py-3 text-sm font-semibold capitalize disabled:cursor-not-allowed disabled:opacity-40 ${deliveryMethod === method ? 'border-orange-500 bg-orange-50 text-orange-700' : 'border-gray-200 text-gray-600'}`}>{method}</button>;
              })}
            </div>
            {deliveryMethod === 'delivery' && <div className="mt-3 grid gap-3 sm:grid-cols-2"><label className="text-sm font-medium text-gray-700">City<Input required value={city} onChange={(event) => setCity(event.target.value)} className="mt-1 h-11" /></label><label className="text-sm font-medium text-gray-700">State<Input required value={state} onChange={(event) => setState(event.target.value)} className="mt-1 h-11" /></label><label className="text-sm font-medium text-gray-700 sm:col-span-2">Delivery address<Input required value={address} onChange={(event) => setAddress(event.target.value)} className="mt-1 h-11" /></label><p className="flex items-center gap-1 text-xs text-gray-500 sm:col-span-2"><MapPin size={13} /> Delivery is priced by the server before you pay.</p></div>}
          </section>
          {capabilityError && <p role="alert" className="text-sm text-red-600">Could not check payment availability. Please try again.</p>}
          {capabilities && !capabilities.canCheckout && <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">Online payment is currently unavailable at this store.</p>}
          {capabilities?.purchaseRequest && <p className="rounded-xl bg-blue-50 px-4 py-3 text-sm text-blue-800">This store has not finished payment setup. You can send a purchase request without paying now.</p>}
          {capabilities?.pickupReservation && !capabilities.card && <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">Pickup reservation is available. Payment is made in store and is not confirmed online.</p>}
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          <Button disabled={busy || !hasItems || (!capabilities?.canCheckout && !capabilities?.purchaseRequest) || (capabilities?.pickupReservation && !capabilities.card && !capabilities.purchaseRequest && deliveryMethod !== 'pickup')} className="h-12 w-full rounded-xl bg-orange-600 font-bold hover:bg-orange-700">{busy ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Preparing order…</> : capabilities?.purchaseRequest && !capabilities.canCheckout ? 'Send purchase request' : capabilities?.card ? 'Review secure payment' : 'Reserve and pay at pickup'}</Button>
          <p className="text-center text-xs text-gray-400">No account or URA wallet is created for guest checkout.</p>
        </form>
      )}
    </main>
  );
}
