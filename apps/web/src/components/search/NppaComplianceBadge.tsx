import { ShieldCheck, ShieldAlert } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { formatCurrency } from "@/utils/format";

// unitPrice is the price of one tablet or capsule; the ceiling is set per unit.
export function NppaComplianceBadge({ ceiling, unitPrice, sample }: { ceiling?: number; unitPrice?: number; sample?: boolean }) {
  if (!ceiling) return null;
  const over = unitPrice !== undefined && unitPrice > ceiling;
  return (
    <Badge className={over ? "bg-coral/10 text-coral" : "bg-mint/10 text-mint"}>
      {over ? <ShieldAlert className="mr-1 size-3" /> : <ShieldCheck className="mr-1 size-3" />}
      {over ? "Above" : ""} NPPA ceiling {formatCurrency(ceiling)}/unit{sample ? " (sample)" : ""}
    </Badge>
  );
}
