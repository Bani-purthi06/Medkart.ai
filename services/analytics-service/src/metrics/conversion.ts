// Click-outs divided by comparisons viewed, as a percentage.
export function conversionRate(clickOuts: number, comparisonViews: number): number {
  return comparisonViews > 0 ? Math.round((clickOuts / comparisonViews) * 1000) / 10 : 0;
}
