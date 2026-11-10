// Makes user input and catalogue names comparable: "Paracetamol 650mg Tablets" -> "paracetamol 650 tablet".
export function canonicalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9.\s]/g, ' ')
    .replace(/(\d)\s*(mg|mcg|gm|g|ml)\b/g, '$1')
    .replace(/\b(tablet|capsule|syrup|injection|drop|cream|gel)s\b/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}
