// Savings for one click-out: the highest in-stock price for the same medicine minus the price chosen.
export function clickSavings(chosenPrice: number, availablePrices: number[]): number {
  if (availablePrices.length === 0) return 0;
  return Math.max(0, Math.round((Math.max(...availablePrices) - chosenPrice) * 100) / 100);
}
