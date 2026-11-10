import { comparisonSchema, type Comparison } from '../schema/comparison';

// Throws if a mapper ever produces something that breaks the unified contract.
export function assertComparison(value: unknown): Comparison {
  return comparisonSchema.parse(value);
}
