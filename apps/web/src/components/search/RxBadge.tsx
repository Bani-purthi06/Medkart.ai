import { Badge } from "@/components/ui/Badge";

export function RxBadge({ required }: { required: boolean }) {
  return (
    <Badge className={required ? "bg-amber/20 text-amber-800" : "bg-mint/10 text-mint"}>
      {required ? "Prescription required" : "No prescription needed"}
    </Badge>
  );
}
