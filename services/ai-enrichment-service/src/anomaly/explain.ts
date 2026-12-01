export const FEATURES = ['ceiling_ratio', 'median_deviation', 'discount', 'mrp_ceiling_ratio'] as const;
export type FeatureName = (typeof FEATURES)[number];

export interface Contribution {
  feature: FeatureName;
  value: number;
  // Share of the anomaly score this feature is responsible for.
  contribution: number;
  reason: string;
}

export interface ExplainContext {
  unitPrice: number;
  unitMrp: number;
  ceiling: number | null;
  ceilingIsSample: boolean;
}

const pct = (x: number) => `${Math.round(Math.abs(x) * 100)}%`;
const rupees = (x: number) => `₹${x.toFixed(2)}`;

export function reasonFor(feature: FeatureName, value: number, context: ExplainContext): string {
  const sample = context.ceilingIsSample ? ' (sample ceiling, not an official NPPA figure)' : '';
  switch (feature) {
    case 'ceiling_ratio':
      return value > 1
        ? `${rupees(context.unitPrice)} per unit is ${pct(value - 1)} above the NPPA ceiling of ${rupees(context.ceiling!)}${sample}`
        : `${rupees(context.unitPrice)} per unit is ${pct(1 - value)} below the NPPA ceiling of ${rupees(context.ceiling!)}${sample}`;
    case 'median_deviation':
      return `${pct(value)} ${value >= 0 ? 'above' : 'below'} the typical price across platforms`;
    case 'discount':
      return `a discount of ${pct(value)} off MRP`;
    case 'mrp_ceiling_ratio':
      return value > 1
        ? `its MRP of ${rupees(context.unitMrp)} per unit is ${pct(value - 1)} above the NPPA ceiling${sample}`
        : `its MRP per unit relative to the NPPA ceiling is unusual${sample}`;
  }
}

export function explain(contributions: Contribution[], aboveCeiling: boolean): string {
  const main = contributions.filter((c) => c.contribution > 0.01).slice(0, 2);
  const reasons = main.length > 0 ? main : contributions.slice(0, 1);
  const lead = aboveCeiling ? 'Above the government ceiling price: ' : 'Unusual price: ';
  return lead + reasons.map((c) => c.reason).join('; and ') + '.';
}
