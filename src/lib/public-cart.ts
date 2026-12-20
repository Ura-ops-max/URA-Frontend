export interface PublicCartItem {
  productId: string;
  name: string;
  price: number;
  image: string;
  quantity: number;
}

const keyFor = (slug: string) => `ura:public-cart:${slug}`;
const changedEvent = 'ura-public-cart-changed';

export const readPublicCart = (slug: string): PublicCartItem[] => {
  if (!slug || typeof window === 'undefined') return [];
  try {
    const value = JSON.parse(localStorage.getItem(keyFor(slug)) || '[]');
    if (!Array.isArray(value)) return [];
    return value.filter((item) =>
      item && typeof item.productId === 'string' && Number.isInteger(item.quantity) && item.quantity > 0,
    );
  } catch {
    return [];
  }
};

export const addToPublicCart = (slug: string, item: Omit<PublicCartItem, 'quantity'>): void => {
  if (!slug || typeof window === 'undefined') return;
  const current = readPublicCart(slug);
  const existing = current.find((line) => line.productId === item.productId);
  const next = existing
    ? current.map((line) => line.productId === item.productId ? { ...line, quantity: Math.min(99, line.quantity + 1) } : line)
    : [...current, { ...item, quantity: 1 }];
  try {
    localStorage.setItem(keyFor(slug), JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(changedEvent, { detail: slug }));
  } catch {
    // A blocked browser store means the visitor can still use the signed-in cart.
  }
};

export const clearPublicCart = (slug: string): void => {
  if (!slug || typeof window === 'undefined') return;
  try {
    localStorage.removeItem(keyFor(slug));
    window.dispatchEvent(new CustomEvent(changedEvent, { detail: slug }));
  } catch {
    // Ignore storage restrictions.
  }
};

export const PUBLIC_CART_CHANGED_EVENT = changedEvent;
