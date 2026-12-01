import rules from '../../../../data/seeds/conditions-otc/red-flags.json';

const compiled = rules.map((rule) => ({ id: rule.id, label: rule.label, patterns: rule.patterns.map((p) => new RegExp(p, 'i')) }));

export function normaliseText(text: string): string {
  return text.toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, ' ').trim();
}

// Deliberately cautious: "no chest pain" also matches. Sending someone to a doctor needlessly is the safe error.
export function findRedFlags(text: string): { id: string; label: string }[] {
  const normalised = normaliseText(text);
  return compiled.filter((rule) => rule.patterns.some((p) => p.test(normalised))).map(({ id, label }) => ({ id, label }));
}
