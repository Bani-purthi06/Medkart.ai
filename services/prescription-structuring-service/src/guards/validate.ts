import { prescriptionItemSchema, structuredPrescriptionSchema, type StructuredPrescription } from '../schemas/structured';

// Whatever produced the result (rules now, an LLM later), items that break the schema are not trusted:
// they are moved to unparsedLines so a person can still see them, instead of failing the whole prescription.
export function guardStructured(result: StructuredPrescription): StructuredPrescription {
  const items = [];
  const unparsedLines = [...result.unparsedLines];
  for (const item of result.items) {
    const parsed = prescriptionItemSchema.safeParse(item);
    if (parsed.success) items.push(parsed.data);
    else unparsedLines.push(item.rawLine);
  }
  return structuredPrescriptionSchema.parse({ method: result.method, items, unparsedLines });
}
