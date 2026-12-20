import API from '@/lib/axios-client';

export interface PublicOrderInput {
  items: { productId: string; quantity: number }[];
  customer: { phone: string; email?: string };
  fulfilment: {
    method: 'pickup' | 'delivery';
    address?: { city: string; state: string; fullAddress: string };
  };
}

export interface PublicOrderResponse {
  success: boolean;
  order: { id: string; orderNumber: string; totalKobo: number; currency: 'NGN'; itemsTotalKobo?: number; deliveryKobo?: number; platformFeeKobo?: number; deliveryMethod?: 'pickup' | 'delivery'; pickupReservationExpiresAt?: string; pickupReservationStatus?: 'reserved' | 'collected' | 'cancelled' | 'expired' };
  accessCredential: string;
  accessExpiresAt: string;
  checkoutType?: 'online_payment' | 'pickup_reservation';
  paymentStatus?: 'pending' | 'paid' | 'failed';
}

export interface PublicOrderStatus {
  id: string;
  orderNumber: string;
  totalKobo: number;
  itemsTotalKobo: number;
  deliveryKobo: number;
  platformFeeKobo: number;
  currency: 'NGN';
  paymentStatus: 'pending' | 'paid' | 'failed';
  settlementStatus?: 'not_applicable' | 'pending' | 'settled' | 'failed' | 'review';
  fulfilmentStatus: string;
  shopName: string;
  storeSlug: string;
  items: { name: string; quantity: number; priceKobo: number }[];
  deliveryMethod: 'pickup' | 'delivery';
  checkoutType?: 'online_payment' | 'pickup_reservation';
  pickupReservationStatus?: 'reserved' | 'collected' | 'cancelled' | 'expired' | null;
  pickupReservationExpiresAt?: string | null;
}

export interface PublicPaymentAttemptResponse {
  success: boolean;
  attempt: { reference: string; status: 'pending' | 'paid' | 'failed' | 'review' | 'unknown'; checkoutUrl: string | null };
}

export interface PublicCheckoutCapabilities {
  success: boolean;
  methods: { bankTransfer: boolean; card: boolean; pickupReservation: boolean; canCheckout: boolean };
}

export interface MerchantPaymentSetup {
  success: boolean;
  wallet: { currency: 'NGN'; status: string };
  stores: {
    id: string;
    name: string;
    slug: string;
    pickupReservationEnabled: boolean;
    flutterwave: { status: string; nextAction: string };
    nuvion: { status: string; nextAction: string };
  }[];
}

const accessHeaders = (credential: string) => ({ 'x-ura-order-access': credential });

export const publicCheckoutApi = {
  capabilities: async (slug: string) =>
    (await API.get<PublicCheckoutCapabilities>(`/public/stores/${encodeURIComponent(slug)}/checkout-capabilities`)).data,

  createOrder: async (slug: string, input: PublicOrderInput, idempotencyKey = crypto.randomUUID()) =>
    (await API.post<PublicOrderResponse>(`/public/stores/${encodeURIComponent(slug)}/orders`, input, {
      headers: { 'idempotency-key': idempotencyKey },
    })).data,

  createPaymentAttempt: async (
    orderId: string,
    credential: string,
    method: 'bank_transfer' | 'card',
    idempotencyKey = crypto.randomUUID(),
  ) =>
    (await API.post<PublicPaymentAttemptResponse>(`/public/orders/${encodeURIComponent(orderId)}/payment-attempts`, { method }, {
      headers: { ...accessHeaders(credential), 'idempotency-key': idempotencyKey },
    })).data,

  cancelReservation: async (orderId: string, credential: string) =>
    (await API.post<{ success: boolean; pickupReservationStatus: 'cancelled' }>(`/public/orders/${encodeURIComponent(orderId)}/cancel-reservation`, {}, { headers: accessHeaders(credential) })).data,

  status: async (orderId: string, credential: string, verification?: { transactionId: string; txRef: string }) =>
    (await API.get<{ success: boolean; order: PublicOrderStatus }>(`/public/orders/${encodeURIComponent(orderId)}/status`, {
      headers: accessHeaders(credential),
      ...(verification ? { params: { transaction_id: verification.transactionId, tx_ref: verification.txRef } } : {}),
    })).data,
};

export const merchantPaymentApi = {
  setup: async () => (await API.get<MerchantPaymentSetup>('/merchant/payment-setup')).data,
  setPickupReservations: async (businessId: string, enabled: boolean) =>
    (await API.put<{ success: boolean; pickupReservationEnabled: boolean }>(`/merchant/stores/${encodeURIComponent(businessId)}/pickup-reservations`, { enabled })).data,
};
