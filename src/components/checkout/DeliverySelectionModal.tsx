import { useState } from 'react';
import { X, Truck, Store, Loader2, ChevronRight, CreditCard, ShieldCheck, Zap, MapPin } from 'lucide-react';
import CheckoutAd from '@/components/ads/CheckoutAd';
import type { CourierProvider, DeliveryOption } from '@/lib/delivery.service';

type PayMode = 'normal' | 'escrow';

interface DeliverySelectionModalProps {
  /** Product subtotal (no delivery). */
  productTotal: number;
  /** Every courier that can deliver (Chowdeck, Fez), priced by the server. */
  deliveryOptions: DeliveryOption[];
  deliveryLoading: boolean;
  deliveryError: string | null;
  /** Shown under the options, e.g. how to unlock same-day delivery. */
  deliveryHint?: string | null;
  /** Shop this order is with — used to fetch its checkout ad. */
  businessId?: string;
  /** Called with the buyer's choices: courier (null = no delivery) + payment type. */
  onSelect: (option: DeliveryOption | null, mode: PayMode) => void;
  onClose: () => void;
}

const formatNaira = (n: number) =>
  new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    maximumFractionDigits: 0,
  }).format(n);

export default function DeliverySelectionModal({
  productTotal,
  deliveryOptions,
  deliveryLoading,
  deliveryError,
  deliveryHint,
  businessId,
  onSelect,
  onClose,
}: DeliverySelectionModalProps) {
  const [step, setStep] = useState<'delivery' | 'payment'>('delivery');
  const [chosen, setChosen] = useState<DeliveryOption | null>(null);

  const total = productTotal + (chosen?.totalCost ?? 0);

  const choose = (option: DeliveryOption | null) => {
    setChosen(option);
    setStep('payment');
  };

  const courierIcon = (p: CourierProvider) =>
    p === 'chowdeck' ? <Zap className="h-5 w-5" /> : <Truck className="h-5 w-5" />;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4 bg-black/40 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden max-h-[92dvh] overflow-y-auto pb-[env(safe-area-inset-bottom)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-1.5 bg-linear-to-r from-orange-500 to-orange-400" />

        <button aria-label="Close" title="Close"
          onClick={onClose}
          className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 transition-colors"
        >
          <X size={20} />
        </button>

        {/* ── Step 1: Delivery ─────────────────────────────────────── */}
        {step === 'delivery' && (
          <div className="p-6 sm:p-8">
            <h2 className="text-lg font-black text-gray-900">How would you like to receive it?</h2>
            <p className="text-sm text-gray-500 mt-1 mb-6">
              Choose a fulfilment method — this sets your total.
            </p>

            {deliveryLoading ? (
              <div className="mb-3 flex items-center gap-2 rounded-2xl border-2 border-gray-100 p-4 text-sm text-gray-400">
                <Loader2 className="h-4 w-4 animate-spin" /> Getting delivery prices…
              </div>
            ) : deliveryOptions.length === 0 ? (
              <div className="mb-3 flex items-center gap-4 rounded-2xl border-2 border-gray-100 p-4 opacity-70">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-500">
                  <Truck className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="font-black text-gray-900">With Delivery</p>
                  <p className="text-xs text-amber-600 mt-0.5">
                    {deliveryError || 'Select your state on the previous screen first.'}
                  </p>
                </div>
              </div>
            ) : (
              deliveryOptions.map((o) => (
                <button
                  key={o.provider}
                  onClick={() => choose(o)}
                  className="group w-full flex items-center gap-4 rounded-2xl border-2 border-gray-100 p-4 text-left transition hover:border-orange-500 hover:bg-orange-50/40 mb-3"
                >
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-500">
                    {courierIcon(o.provider)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-black text-gray-900">
                      Delivery by {o.providerName}
                      {o.eta && (
                        <span className="ml-2 rounded-full bg-green-50 px-2 py-0.5 text-[11px] font-bold text-green-700 align-middle">
                          {o.eta}
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {formatNaira(productTotal)} + {formatNaira(o.totalCost)} delivery
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-base font-black text-orange-600">
                      {formatNaira(productTotal + o.totalCost)}
                    </p>
                    <ChevronRight className="ml-auto h-4 w-4 text-gray-300 group-hover:text-orange-500" />
                  </div>
                </button>
              ))
            )}

            {deliveryHint && !deliveryLoading && (
              <p className="-mt-1 mb-3 flex items-start gap-1.5 text-xs text-gray-500">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-orange-500" />
                {deliveryHint}
              </p>
            )}

            <button
              onClick={() => choose(null)}
              className="group w-full flex items-center gap-4 rounded-2xl border-2 border-gray-100 p-4 text-left transition hover:border-gray-900 hover:bg-gray-50"
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gray-100 text-gray-700">
                <Store className="h-5 w-5" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-black text-gray-900">Without Delivery</p>
                <p className="text-xs text-gray-500 mt-0.5">Pickup or arrange delivery yourself, no delivery fee</p>
              </div>
              <div className="text-right">
                <p className="text-base font-black text-gray-900">{formatNaira(productTotal)}</p>
                <ChevronRight className="ml-auto h-4 w-4 text-gray-300 group-hover:text-gray-900" />
              </div>
            </button>

            <CheckoutAd businessId={businessId} compact />
          </div>
        )}

        {/* ── Step 2: Payment type ─────────────────────────────────── */}
        {step === 'payment' && (
          <div className="p-6 sm:p-8">
            <button
              onClick={() => setStep('delivery')}
              className="mb-3 text-xs font-bold text-gray-400 hover:text-gray-600"
            >
              ← Delivery
            </button>
            <h2 className="text-lg font-black text-gray-900">How would you like to pay?</h2>
            <p className="text-sm text-gray-500 mt-1 mb-6">
              Total{' '}
              <span className="font-bold text-gray-700">
                {formatNaira(total)}
              </span>
              {' '}· {chosen ? `delivery by ${chosen.providerName}` : 'no delivery'}
            </p>

            {/* Normal — no add-on fee for the buyer */}
            <button
              onClick={() => onSelect(chosen, 'normal')}
              className="group w-full flex items-center gap-4 rounded-2xl border-2 border-gray-100 p-4 text-left transition hover:border-gray-900 hover:bg-gray-50 mb-3"
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gray-900 text-white">
                <CreditCard className="h-5 w-5" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-black text-gray-900">Normal Payment</p>
<p className="text-xs text-gray-500 mt-0.5">
                  No extra fee for you. Goes straight to the seller, so there is no buyer
                  protection.
                </p>
              </div>
              <ChevronRight className="h-4 w-4 text-gray-300 group-hover:text-gray-900" />
            </button>

            {/* Escrow — protected, buyer covers the fee */}
            <button
              onClick={() => onSelect(chosen, 'escrow')}
              className="group w-full flex items-center gap-4 rounded-2xl border-2 border-gray-100 p-4 text-left transition hover:border-orange-500 hover:bg-orange-50/40"
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-500">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-black text-gray-900">Buyer-Protected Payment</p>
                <p className="text-xs text-gray-500 mt-0.5">
                  Your money is held safely until you confirm you got your order (small fee).
                </p>
              </div>
              <ChevronRight className="h-4 w-4 text-gray-300 group-hover:text-orange-500" />
            </button>

            <CheckoutAd businessId={businessId} compact />
          </div>
        )}
      </div>
    </div>
  );
}
