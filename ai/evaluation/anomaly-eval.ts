// Compares the Isolation Forest detector with a simple percentage-threshold rule on generated, labelled listings.
// Usage: npm run eval:anomaly   (writes ai/evaluation/anomaly-report.md)
import { writeFileSync } from 'node:fs';
import path from 'node:path';

import { detectAnomalies, type PriceForCheck } from '../../services/ai-enrichment-service/src/anomaly/detect';
import { seededRandom } from '../../services/ai-enrichment-service/src/anomaly/model/isolation-forest';

type Case = { prices: PriceForCheck[]; ceiling: number; labels: boolean[] };

export function generateCases(count: number, seed = 2024): Case[] {
  const random = seededRandom(seed);
  return Array.from({ length: count }, () => {
    const ceiling = 2 + random() * 18;
    // A third of medicines trade just under the ceiling, where a breach is only a few percent above the others.
    const nearCeiling = random() < 0.33;
    const typical = ceiling * (nearCeiling ? 0.88 + random() * 0.05 : 0.45 + random() * 0.4);
    const prices: PriceForCheck[] = [];
    const labels: boolean[] = [];
    for (let p = 0; p < 5; p++) {
      const roll = random();
      let unit = typical * (0.93 + random() * 0.14);
      let discount = random() * 0.3;
      let label = false;
      if (roll < 0.04) (unit = ceiling * (nearCeiling ? 1.03 + random() * 0.12 : 1.1 + random() * 0.6)), (label = true);
      else if (roll < 0.07) (unit = typical * (0.2 + random() * 0.3)), (discount = 0.6 + random() * 0.25), (label = true);
      else if (roll < 0.1) (unit = typical * (1.45 + random() * 0.5)), (label = true);
      prices.push({ key: String(p), sellingPrice: unit * 10, mrp: (unit * 10) / (1 - discount), units: 10 });
      labels.push(label);
    }
    return { prices, ceiling, labels };
  });
}

function ruleBaseline({ prices }: Case): boolean[] {
  const sorted = prices.map((p) => p.sellingPrice).sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  return prices.map((p) => Math.abs(p.sellingPrice / median - 1) > 0.35);
}

export function metrics(predicted: boolean[], actual: boolean[]) {
  const count = (p: boolean, a: boolean) => predicted.filter((v, i) => v === p && actual[i] === a).length;
  const [tp, fp, fn, tn] = [count(true, true), count(true, false), count(false, true), count(false, false)];
  const precision = tp / (tp + fp || 1);
  const recall = tp / (tp + fn || 1);
  return { precision, recall, f1: (2 * precision * recall) / (precision + recall || 1), falsePositiveRate: fp / (fp + tn || 1) };
}

export function evaluate(count = 600) {
  const cases = generateCases(count);
  const actual = cases.flatMap((c) => c.labels);
  const results = cases.map((c) => detectAnomalies(c.prices, { ceilingPerUnit: c.ceiling, isSample: true }));
  return {
    listings: actual.length,
    anomalies: actual.filter(Boolean).length,
    detector: metrics(results.flatMap((r) => r.map((x) => x.flagged)), actual),
    modelOnly: metrics(results.flatMap((r) => r.map((x) => x.flagged && !x.aboveCeiling)), actual),
    ceilingOnly: metrics(results.flatMap((r) => r.map((x) => x.aboveCeiling)), actual),
    baseline: metrics(cases.flatMap(ruleBaseline), actual)
  };
}

if (require.main === module) {
  const result = evaluate();
  const row = (name: string, m: ReturnType<typeof metrics>) =>
    `| ${name} | ${m.precision.toFixed(3)} | ${m.recall.toFixed(3)} | ${m.f1.toFixed(3)} | ${m.falsePositiveRate.toFixed(3)} |`;
  const report = [
    '# Price anomaly detector evaluation',
    '',
    `${result.listings} generated listings, ${result.anomalies} planted anomalies (above ceiling, deep discount, overpriced).`,
    '',
    '| Method | Precision | Recall | F1 | False positive rate |',
    '|---|---|---|---|---|',
    row('Isolation Forest + ceiling rule (what the app uses)', result.detector),
    row('Ceiling rule alone', result.ceilingOnly),
    row('Isolation Forest alone (below-ceiling flags)', result.modelOnly),
    row('Baseline: more than 35% from median', result.baseline),
    '',
    '**Reading this:** the ceiling rule catches regulatory breaches; the model adds the unusual prices below the ceiling.',
    '',
    '**Limitation:** the listings and labels are generated, so these numbers show the method works as designed.',
    'They say nothing about accuracy on real pharmacy data; that needs a labelled set of real listings.',
    ''
  ].join('\n');
  writeFileSync(path.join(__dirname, 'anomaly-report.md'), report);
  console.log(report);
}
