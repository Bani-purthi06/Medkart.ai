import { z } from 'zod';

export const MEDICINE_FORMS = ['tablet', 'capsule', 'syrup', 'injection', 'drops', 'ointment', 'cream', 'gel', 'inhaler', 'sachet'] as const;
export const INSTRUCTIONS = ['after_food', 'before_food', 'empty_stomach', 'at_bedtime'] as const;

export const prescriptionItemSchema = z.object({
  lineNo: z.number().int().positive(),
  rawLine: z.string().min(1),
  drugName: z.string().min(2).regex(/[a-z]/i),
  form: z.enum(MEDICINE_FORMS).optional(),
  strength: z.string().optional(),
  dose: z.object({ morning: z.number().min(0).max(4), afternoon: z.number().min(0).max(4), night: z.number().min(0).max(4) }).optional(),
  timesPerDay: z.number().positive().max(6).optional(),
  asNeeded: z.boolean(),
  frequencyText: z.string().optional(),
  durationDays: z.number().int().positive().max(365).optional(),
  instructions: z.enum(INSTRUCTIONS).optional(),
  confidence: z.number().min(0).max(1)
});

export const structuredPrescriptionSchema = z.object({
  method: z.enum(['rule_based', 'llm']),
  items: z.array(prescriptionItemSchema),
  unparsedLines: z.array(z.string())
});

export type PrescriptionItem = z.infer<typeof prescriptionItemSchema>;
export type StructuredPrescription = z.infer<typeof structuredPrescriptionSchema>;
export type MedicineForm = (typeof MEDICINE_FORMS)[number];
export type Instruction = (typeof INSTRUCTIONS)[number];
