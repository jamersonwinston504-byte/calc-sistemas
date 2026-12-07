// Stripe Price IDs — fonte única de verdade
export const STRIPE_PRICES = {
 essencial: 'price_1TKSxKK24aOMyS6nRo1IuyTu',
 consultor: 'price_1TKSzBK24aOMyS6nYV22k8Y1',
 escritorio: 'price_1TKSyZK24aOMyS6ndipK0SEK',
} as const;

// Mapeamento inverso: price_id → nome do plano
export const PRICE_TO_PLAN: Record<string, string> = Object.fromEntries(
 Object.entries(STRIPE_PRICES).map(([plan, priceId]) => [priceId, plan])
);
