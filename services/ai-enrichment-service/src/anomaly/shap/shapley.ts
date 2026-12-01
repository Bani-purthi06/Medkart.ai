const factorial = (n: number): number => (n <= 1 ? 1 : n * factorial(n - 1));

// Exact Shapley values. A feature that is "absent" takes its baseline (typical) value.
// Cost is 2^features, which is trivial for the four price features used here.
export function exactShapley(score: (x: number[]) => number, point: number[], baseline: number[]): number[] {
  const n = point.length;
  const cache = new Map<number, number>();
  const value = (mask: number) => {
    let v = cache.get(mask);
    if (v === undefined) {
      v = score(point.map((x, i) => (mask & (1 << i) ? x : baseline[i])));
      cache.set(mask, v);
    }
    return v;
  };

  return point.map((_, i) => {
    let total = 0;
    for (let mask = 0; mask < 1 << n; mask++) {
      if (mask & (1 << i)) continue;
      const size = mask.toString(2).split('1').length - 1;
      const weight = (factorial(size) * factorial(n - size - 1)) / factorial(n);
      total += weight * (value(mask | (1 << i)) - value(mask));
    }
    return total;
  });
}
