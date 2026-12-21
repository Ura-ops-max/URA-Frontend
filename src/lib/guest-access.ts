// Which in-app pages a signed-out visitor may view. Browsing is open; acting
// (like, comment, cart, follow, message, post) asks them to sign in.
// Everything else under /dashboard (chat, wallet, orders, cart, checkout,
// settings, notifications, create post…) still needs an account.

const GUEST_PATHS: RegExp[] = [
  /^\/dashboard\/?$/, // the main feed
  /^\/dashboard\/product\/(?!cart\/?$)[^/]+\/?$/, // a single product (not the cart)
];

export const isGuestAllowedPath = (path: string): boolean => GUEST_PATHS.some((re) => re.test(path));

const orderAccessKey = (orderId: string) => `ura:guest-order-access:${orderId}`;
const storeOrderKey = (slug: string) => `ura:guest-store-order:${slug}`;

export const saveGuestStoreOrder = (slug: string, orderId: string): void => {
  if (!slug || !orderId) return;
  try { sessionStorage.setItem(storeOrderKey(slug), orderId); } catch { /* Storage may be blocked. */ }
};

export const getGuestStoreOrder = (slug: string): string | null => {
  if (!slug) return null;
  try { return sessionStorage.getItem(storeOrderKey(slug)); } catch { return null; }
};

export const clearGuestStoreOrder = (slug: string): void => {
  if (!slug) return;
  try { sessionStorage.removeItem(storeOrderKey(slug)); } catch { /* Storage may be blocked. */ }
};

/** Keep the opaque order-scoped credential in this tab, never in a URL. */
export const saveGuestOrderAccess = (orderId: string, credential: string): void => {
  if (!orderId || !credential) return;
  try {
    sessionStorage.setItem(orderAccessKey(orderId), credential);
  } catch {
    // The caller can ask the shopper to keep this tab open if storage is blocked.
  }
};

export const getGuestOrderAccess = (orderId: string): string | null => {
  if (!orderId) return null;
  try {
    return sessionStorage.getItem(orderAccessKey(orderId));
  } catch {
    return null;
  }
};

export const clearGuestOrderAccess = (orderId: string): void => {
  if (!orderId) return;
  try {
    sessionStorage.removeItem(orderAccessKey(orderId));
  } catch {
    // Ignore storage restrictions.
  }
};
