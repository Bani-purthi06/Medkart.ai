import { explain, FEATURES, reasonFor, type Contribution } from './explain';
import { IsolationForest, seededRandom } from './model/isolation-forest';
import { exactShapley } from './shap/shapley';

export interface PriceForCheck {
  key: string;
  sellingPrice: number;
  mrp: number;
  units: number | null;
}

export interface AnomalyResult {
  key: string;
  flagged: boolean;
  aboveCeiling: boolean;
  // 0-100 unusualness from the model.
  score: number;
  explanation: string | null;
  contributions: Contribution[];
}

const BASELINE = [0.7, 0, 0.17, 0.85];
// Smaller differences than these are ordinary market noise even if the model finds them unusual.
const MATERIAL_MEDIAN_GAP = 0.25;
const MATERIAL_DISCOUNT = 0.5;

let model: { forest: IsolationForest; threshold: number } | null = null;

// Until enough real price data exists, "normal" is learned from a fixed synthetic market sample.
function trainingData(count = 1000): number[][] {
  const random = seededRandom(7);
  const normal = (sd: number) => sd * Math.sqrt(-2 * Math.log(random() || 1e-9)) * Math.cos(2 * Math.PI * random());
  return Array.from({ length: count }, () => {
    const discount = random() * 0.35;
    const mrpRatio = 0.35 + random() * 0.7;
    const ceilingRatio = Math.min(1, mrpRatio * (1 - discount));
    return [ceilingRatio, normal(0.07), discount, mrpRatio];
  });
}

export function anomalyModel() {
  if (!model) {
    const data = trainingData();
    const forest = new IsolationForest(data, { trees: 100, sampleSize: 256, seed: 42 });
    const scores = data.map((p) => forest.score(p)).sort((a, b) => a - b);
    model = { forest, threshold: scores[Math.floor(scores.length * 0.98)] };
  }
  return model;
}

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

export function detectAnomalies(prices: PriceForCheck[], ceiling: { ceilingPerUnit: number; isSample: boolean } | null): AnomalyResult[] {
  const { forest, threshold } = anomalyModel();
  // Per-unit comparison needs every pack size to be readable; otherwise compare pack prices.
  const perUnit = prices.every((p) => p.units !== null);
  const comparable = prices.map((p) => (perUnit ? p.sellingPrice / p.units! : p.sellingPrice));

  return prices.map((price, i) => {
    const unitPrice = price.units ? price.sellingPrice / price.units : price.sellingPrice;
    const unitMrp = price.units ? price.mrp / price.units : price.mrp;
    const useCeiling = ceiling !== null && price.units !== null ? ceiling.ceilingPerUnit : null;
    const point = [
      useCeiling ? unitPrice / useCeiling : BASELINE[0],
      // The median of all listings, so a single extreme entry cannot make the normal ones look odd.
      comparable.length >= 3 ? comparable[i] / median(comparable) - 1 : 0,
      price.mrp > 0 ? Math.max(0, (price.mrp - price.sellingPrice) / price.mrp) : 0,
      useCeiling ? unitMrp / useCeiling : BASELINE[3]
    ];

    const aboveCeiling = useCeiling !== null && unitPrice > useCeiling + 1e-9;
    const raw = forest.score(point);
    const material = Math.abs(point[1]) >= MATERIAL_MEDIAN_GAP || point[2] >= MATERIAL_DISCOUNT;
    const flagged = aboveCeiling || (raw > threshold && material);

    let contributions: Contribution[] = [];
    if (flagged) {
      const shapley = exactShapley((x) => forest.score(x), point, BASELINE);
      const context = { unitPrice, unitMrp, ceiling: useCeiling, ceilingIsSample: ceiling?.isSample ?? false };
      contributions = FEATURES.map((feature, f) => ({
        feature,
        value: Math.round(point[f] * 1000) / 1000,
        contribution: Math.round(shapley[f] * 1000) / 1000,
        reason: useCeiling === null && (f === 0 || f === 3) ? '' : reasonFor(feature, point[f], context)
      }))
        .filter((c) => c.reason)
        .sort((a, b) => b.contribution - a.contribution);
      // A breach of the ceiling is the most important fact, so it is always stated first.
      if (aboveCeiling) contributions.sort((a, b) => Number(b.feature === 'ceiling_ratio') - Number(a.feature === 'ceiling_ratio'));
    }

    return {
      key: price.key,
      flagged,
      aboveCeiling,
      score: Math.round(raw * 100),
      explanation: flagged ? explain(contributions, aboveCeiling) : null,
      contributions
    };
  });
}

// Penalty fed into ranking: a ceiling breach always counts heavily.
export function rankingPenalty(result: { flagged: boolean; aboveCeiling: boolean; score: number }): number {
  if (!result.flagged) return 0;
  return result.aboveCeiling ? Math.max(80, result.score) : result.score;
}
