export function minPriceCents() {
  return parseInt(process.env.SNIPES_MIN_PRICE_CENTS || '200', 10);
}
