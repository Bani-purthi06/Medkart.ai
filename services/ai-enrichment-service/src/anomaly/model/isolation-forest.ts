// Isolation Forest (Liu et al., 2008): points that random splits separate quickly are unusual.
type Node = { size: number } | { feature: number; split: number; left: Node; right: Node };

export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Average path length of an unsuccessful search in a binary tree of n points.
const averagePath = (n: number) => (n <= 1 ? 0 : n === 2 ? 1 : 2 * (Math.log(n - 1) + 0.5772156649) - (2 * (n - 1)) / n);

function build(points: number[][], depth: number, maxDepth: number, random: () => number): Node {
  if (depth >= maxDepth || points.length <= 1) return { size: points.length };
  const splittable = points[0]
    .map((_, feature) => {
      const values = points.map((p) => p[feature]);
      return { feature, min: Math.min(...values), max: Math.max(...values) };
    })
    .filter((f) => f.max > f.min);
  if (splittable.length === 0) return { size: points.length };
  const { feature, min, max } = splittable[Math.floor(random() * splittable.length)];
  const split = min + random() * (max - min);
  return {
    feature,
    split,
    left: build(points.filter((p) => p[feature] < split), depth + 1, maxDepth, random),
    right: build(points.filter((p) => p[feature] >= split), depth + 1, maxDepth, random)
  };
}

function pathLength(point: number[], node: Node, depth: number): number {
  if ('size' in node) return depth + averagePath(node.size);
  return pathLength(point, point[node.feature] < node.split ? node.left : node.right, depth + 1);
}

export class IsolationForest {
  private readonly trees: Node[];
  private readonly sampleSize: number;

  constructor(data: number[][], options: { trees?: number; sampleSize?: number; seed?: number } = {}) {
    if (data.length < 2) throw new Error('Isolation Forest needs at least 2 training points');
    const random = seededRandom(options.seed ?? 42);
    this.sampleSize = Math.min(options.sampleSize ?? 256, data.length);
    const maxDepth = Math.ceil(Math.log2(this.sampleSize));
    this.trees = Array.from({ length: options.trees ?? 100 }, () => {
      const pool = [...data];
      for (let i = 0; i < this.sampleSize; i++) {
        const j = i + Math.floor(random() * (pool.length - i));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      return build(pool.slice(0, this.sampleSize), 0, maxDepth, random);
    });
  }

  // 0-1: around 0.5 or lower is ordinary, closer to 1 is more isolated.
  score(point: number[]): number {
    const mean = this.trees.reduce((sum, tree) => sum + pathLength(point, tree, 0), 0) / this.trees.length;
    return Math.pow(2, -mean / averagePath(this.sampleSize));
  }
}
