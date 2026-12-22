import { useCallback, useEffect, useRef, useState } from 'react';
import { X, Check, Loader2, Wallet, ShieldCheck, Info, Copy, Landmark } from 'lucide-react';
import { toast } from 'sonner';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import CheckoutAd from '@/components/ads/CheckoutAd';
import SendOrderToShop from '@/components/orders/SendOrderToShop';
import { orderAPI } from '@/lib/api';
import { useWalletBalance } from '@/hooks/api/use-wallet-balance';
import {
  paymentsApi,
  paymentErrorMessage,
  type BankTransferDetails,
  type PaymentType,
  type StartPaymentResponse,
} from '@/lib/payments-api';

interface CheckoutPaymentModalProps {
  orderId: string;
  orderNumber?: string;
  paymentType: PaymentType;
  payment: StartPaymentResponse;
  businessId?: string;
  onClose: () => void;
  onPaid: () => void;
}

type Phase = 'ready' | 'confirming' | 'paid' | 'slow';

const POLL_MS = 4_000;
const POLL_FOR_MS = 3 * 60_000;

const formatNaira = (n: number) =>
  new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    maximumFractionDigits: 2,
  }).format(n);

export default function CheckoutPaymentModal({
  orderId,
  orderNumber,
  paymentType,
  payment,
  businessId,
  onClose,
  onPaid,
}: CheckoutPaymentModalProps) {
  const [phase, setPhase] = useState<Phase>('ready');
  const [bankTransfer, setBankTransfer] = useState<BankTransferDetails>(payment.bankTransfer);
  const [walletBusy, setWalletBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [attemptFailed, setAttemptFailed] = useState(false);

  const { data: orderData } = useQuery({
    queryKey: ['order', orderId, 'for-whatsapp'],
    queryFn: async () => (await orderAPI.getOrderById(orderId)).data?.order,
    enabled: attemptFailed,
    staleTime: 60_000,
  });
  const { data: wallet } = useWalletBalance(payment.customerId);

  const mountedRef = useRef(true);
  const pollTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (pollTimer.current) clearTimeout(pollTimer.current);
    };
  }, []);

  const finishPaid = useCallback(() => {
    setPhase('paid');
    toast.success('Payment confirmed. Your order is being processed.');
    setTimeout(() => mountedRef.current && onPaid(), 1200);
  }, [onPaid]);

  // If the virtual account number is still provisioning, poll status until active.
  useEffect(() => {
    if (bankTransfer.accountNumber) return;
    const t = setInterval(async () => {
      if (!mountedRef.current) return;
      try {
        const s = await paymentsApi.status(orderId);
        if (s.paymentStatus === 'paid') {
          clearInterval(t);
          finishPaid();
          return;
        }
        if (s.bankTransfer?.accountNumber) {
          setBankTransfer(s.bankTransfer);
          clearInterval(t);
        }
      } catch {
        /* ignore */
      }
    }, 3000);
    return () => clearInterval(t);
  }, [bankTransfer.accountNumber, orderId, finishPaid]);

  const waitForConfirmation = useCallback(() => {
    setPhase('confirming');
    const until = Date.now() + POLL_FOR_MS;
    const check = async () => {
      if (!mountedRef.current) return;
      try {
        const s = await paymentsApi.status(orderId);
        if (s.paymentStatus === 'paid') return finishPaid();
      } catch {
        /* network blip: keep waiting */
      }
      if (Date.now() >= until) {
        if (mountedRef.current) {
          setAttemptFailed(true);
          setPhase('slow');
        }
        return;
      }
      pollTimer.current = setTimeout(() => void check(), POLL_MS);
    };
    void check();
  }, [orderId, finishPaid]);

  const copyAccountNumber = async () => {
    if (!bankTransfer.accountNumber) return;
    try {
      await navigator.clipboard.writeText(bankTransfer.accountNumber);
      setCopied(true);
      toast.success('Account number copied');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Could not copy account number');
    }
  };

  const canPayFromWallet = Boolean(payment.customerId) && (wallet?.mainBalance ?? 0) >= payment.amountToPay;
  const payWithWallet = async () => {
    if (walletBusy) return;
    setWalletBusy(true);
    try {
      const s = await paymentsApi.payFromWallet(orderId);
      if (s.paymentStatus === 'paid') finishPaid();
      else waitForConfirmation();
    } catch (err: any) {
      if (err?.response?.data?.code === 'ALREADY_PAID') return finishPaid();
      toast.error(paymentErrorMessage(err, 'Could not pay from your wallet. Please try again.'));
    } finally {
      if (mountedRef.current) setWalletBusy(false);
    }
  };

  const { breakdown } = payment;
  const busy = phase === 'confirming' || walletBusy;
  const showChoices = phase === 'ready';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4 bg-black/40 backdrop-blur-sm"
      onClick={busy ? undefined : onClose}
    >
      <div
        className="relative w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden max-h-[92dvh] overflow-y-auto pb-[env(safe-area-inset-bottom)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 h-1.5 bg-linear-to-r from-orange-500 to-orange-400" />

        {!busy && (
          <button
            onClick={onClose}
            aria-label="Close"
            className="absolute top-4 right-4 z-10 text-gray-400 hover:text-gray-600 transition-colors"
          >
            <X size={20} />
          </button>
        )}

        <div className="p-5 sm:p-8">
          <div className="mx-auto -mt-1 mb-4 h-1.5 w-10 rounded-full bg-gray-200 sm:hidden" aria-hidden />
          <div className="flex items-center gap-4 mb-6 pr-8">
            <div className="w-12 h-12 rounded-2xl bg-orange-50 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-6 h-6 text-orange-500" />
            </div>
            <div>
              <h2 className="text-lg font-black text-gray-900 leading-tight">Complete Payment</h2>
              <p className="text-xs text-gray-400 font-bold uppercase tracking-widest mt-0.5">
                {paymentType === 'normal' ? 'Normal Payment' : 'Buyer-Protected Payment'}
                {orderNumber ? ` · ${orderNumber}` : ''}
              </p>
            </div>
          </div>

          <dl className="mb-6 space-y-2 rounded-2xl bg-gray-50 px-4 py-3 text-sm">
            <Row label="Items" value={formatNaira(breakdown.items)} />
            {breakdown.delivery > 0 && <Row label="Delivery" value={formatNaira(breakdown.delivery)} />}
            {breakdown.serviceFee > 0 && <Row label="Service fee" value={formatNaira(breakdown.serviceFee)} />}
            <div className="flex items-baseline justify-between border-t border-gray-200 pt-2">
              <dt className="text-[10px] font-black uppercase tracking-widest text-orange-500">Total</dt>
              <dd className="text-xl font-black text-orange-600">{formatNaira(breakdown.total)}</dd>
            </div>
          </dl>

          {phase === 'confirming' && (
            <div className="py-8 flex flex-col items-center gap-3 text-gray-500" role="status">
              <Loader2 className="h-7 w-7 animate-spin text-orange-400" />
              <p className="text-sm font-bold">Confirming your bank transfer...</p>
              <p className="text-xs text-gray-400 text-center">
                We&apos;re checking for your transfer. This usually takes a few seconds.
              </p>
              <Button
                variant="outline"
                onClick={() => setPhase('ready')}
                className="mt-2 rounded-xl text-xs"
              >
                Show account details again
              </Button>
            </div>
          )}

          {phase === 'slow' && (
            <div className="py-6 flex flex-col items-center gap-3 text-center" role="status">
              <p className="text-sm font-bold text-gray-900">We&apos;re still confirming your transfer</p>
              <p className="text-xs text-gray-500">
                You&apos;ll get a notice as soon as it arrives. You don&apos;t need to transfer again.
              </p>
              <Button onClick={onPaid} className="mt-2 rounded-xl bg-gray-900 hover:bg-black">
                Go to my order
              </Button>
            </div>
          )}

          {phase === 'paid' && (
            <div className="py-8 flex flex-col items-center gap-3" role="status">
              <div className="w-14 h-14 rounded-full bg-green-50 flex items-center justify-center">
                <Check className="h-7 w-7 text-green-500" />
              </div>
              <p className="text-sm font-black text-gray-900">Payment confirmed!</p>
              <p className="text-xs text-gray-400 text-center">Your order is being processed.</p>
            </div>
          )}

          {showChoices && (
            <>
              <div className="rounded-2xl border border-orange-100 bg-orange-50/40 p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-orange-600">
                  <Landmark size={15} />
                  Pay via Bank Transfer
                </div>

                {bankTransfer.accountNumber ? (
                  <div className="space-y-2 text-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-gray-500">Bank</span>
                      <span className="font-bold text-gray-900">{bankTransfer.bankName || 'Nuvion Bank'}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-gray-500">Account Number</span>
                      <button
                        type="button"
                        onClick={() => void copyAccountNumber()}
                        className="flex items-center gap-1.5 font-mono text-base font-black text-gray-900 hover:text-orange-600"
                      >
                        {bankTransfer.accountNumber}
                        {copied ? <Check size={14} className="text-green-600" /> : <Copy size={14} />}
                      </button>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-gray-500">Account Name</span>
                      <span className="font-semibold text-gray-800 truncate max-w-[200px]">
                        {bankTransfer.accountName || 'URA Marketplace'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-gray-500">Exact Amount</span>
                      <span className="font-black text-orange-600">{formatNaira(payment.amountToPay)}</span>
                    </div>
                  </div>
                ) : (
                  <div className="py-3 flex items-center gap-2 text-xs text-gray-500">
                    <Loader2 size={15} className="animate-spin text-orange-500" />
                    Generating your dedicated transfer account number...
                  </div>
                )}

                <Button
                  onClick={waitForConfirmation}
                  disabled={!bankTransfer.accountNumber || busy}
                  className="w-full h-12 rounded-xl font-bold gap-2 bg-orange-500 hover:bg-orange-600 text-sm disabled:opacity-50"
                >
                  I&apos;ve sent {formatNaira(payment.amountToPay)}
                </Button>
                <p className="text-center text-[11px] text-gray-400">
                  Secured by Nuvion · Transfer the exact amount above from any Nigerian bank app.
                </p>
              </div>

              {canPayFromWallet && (
                <div className="mt-4 rounded-2xl border border-gray-100 p-4">
                  <div className="flex items-center justify-between mb-3">
                    <span className="flex items-center gap-2 text-[11px] font-black uppercase tracking-wider text-gray-500">
                      <Wallet size={16} className="text-orange-500" />
                      Wallet balance
                    </span>
                    <span className="text-sm font-black text-gray-900">
                      {formatNaira(wallet?.mainBalance ?? 0)}
                    </span>
                  </div>
                  <Button
                    variant="outline"
                    onClick={() => void payWithWallet()}
                    disabled={busy}
                    className="w-full h-12 rounded-xl font-bold gap-2 border-gray-200"
                  >
                    {walletBusy ? <Loader2 className="animate-spin" size={16} /> : <Wallet size={16} />}
                    Pay from wallet
                  </Button>
                </div>
              )}

              {paymentType === 'normal' ? (
                <p className="mt-5 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-xs leading-relaxed text-amber-800">
                  <Info size={14} className="mt-0.5 shrink-0" />
                  Normal Payment goes straight to the seller. For protection, choose Buyer-Protected
                  Payment.
                </p>
              ) : (
                <div className="mt-5 flex items-center justify-center gap-2 text-gray-400">
                  <ShieldCheck size={14} className="text-blue-400" />
                  <span className="text-[10px] font-black uppercase tracking-widest">
                    Held safely until you confirm delivery
                  </span>
                </div>
              )}
            </>
          )}

          {showChoices && attemptFailed && orderData?.business?.businessName && (
            <div className="mt-5 border-t border-gray-100 pt-4">
              <SendOrderToShop
                shopName={orderData.business.businessName}
                shopPhone={orderData.business.contact?.phone}
                orderNumber={orderData.orderNumber}
                items={orderData.items ?? []}
                total={orderData.totalAmount}
                paid={false}
              />
            </div>
          )}

          {(showChoices || phase === 'confirming') && <CheckoutAd businessId={businessId} compact />}
        </div>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between">
      <dt className="text-gray-500">{label}</dt>
      <dd className="font-semibold text-gray-900">{value}</dd>
    </div>
  );
}
