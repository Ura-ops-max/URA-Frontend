// Payment calls go to URA's backend only. The backend talks to Nuvion.
import API from '@/lib/axios-client';

export type PaymentType = 'normal' | 'protected';

export interface PaymentBreakdown {
  items: number;
  delivery: number;
  serviceFee: number;
  total: number;
}

export interface BankTransferDetails {
  accountNumber: string | null;
  bankName: string | null;
  accountName: string | null;
  status: 'active' | 'pending';
}

export interface StartPaymentResponse {
  reference: string;
  amountToPay: number;
  breakdown: PaymentBreakdown;
  customerId?: string;
  paymentType: PaymentType;
  bankTransfer: BankTransferDetails;
}

export interface PaymentStatus {
  paymentStatus: 'pending' | 'paid' | 'failed';
  status: string;
  paymentType: PaymentType;
  payoutReleased: boolean;
  disputeStatus: 'open' | 'investigating' | 'refunded' | 'split' | 'resolved' | null;
  bankTransfer?: BankTransferDetails | null;
}

export interface DisputeEntry {
  from: 'buyer' | 'seller';
  name: string | null;
  message: string | null;
  proofUrl: string | null;
  at: string | null;
}

export const paymentsApi = {
  start: async (orderId: string): Promise<StartPaymentResponse> =>
    (await API.post(`/orders/${orderId}/pay`)).data,
  status: async (orderId: string): Promise<PaymentStatus> =>
    (await API.get(`/orders/${orderId}/payment-status`)).data,
  payFromWallet: async (orderId: string): Promise<PaymentStatus> =>
    (await API.post(`/orders/${orderId}/pay-from-wallet`)).data,
  confirmReceived: async (orderId: string) =>
    (await API.post(`/orders/${orderId}/confirm-received`)).data,
  claim: async (orderId: string) => (await API.post(`/orders/${orderId}/claim`)).data,
  submitDispute: async (orderId: string, message: string, file?: File | null) => {
    const form = new FormData();
    form.append('message', message);
    if (file) form.append('file', file);
    return (await API.post(`/orders/${orderId}/dispute`, form)).data;
  },
  getDispute: async (
    orderId: string,
  ): Promise<{ dispute: { status: string; openedAt: string | null; entries: DisputeEntry[] } | null }> =>
    (await API.get(`/orders/${orderId}/dispute`)).data,
  /** Buyer: cancel an order that is not paid yet. */
  cancel: async (orderId: string) => (await API.post(`/orders/${orderId}/cancel`)).data,
  /** Seller: can't fill a Buyer-Protected order. Stock goes back on sale. */
  reject: async (orderId: string, reason?: string) =>
    (await API.post(`/orders/${orderId}/reject`, reason ? { reason } : {})).data,
  /** Buyer: money back after the shop rejected the order. */
  refund: async (orderId: string): Promise<{ refunded: boolean; pending?: boolean }> =>
    (await API.post(`/orders/${orderId}/refund`)).data,
};

/** A readable message from an API error. */
export const paymentErrorMessage = (err: any, fallback: string): string =>
  err?.response?.data?.message || fallback;
