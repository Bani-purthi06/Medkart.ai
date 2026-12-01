import { Link } from "react-router-dom";
import type { Medicine, PrescriptionItem } from "@/types";
import { Button } from "@/components/ui/Button";
import { cn } from "@/utils/cn";
import { formatCurrency } from "@/utils/format";

function describeDose(item: PrescriptionItem) {
  const parts = [
    item.dose ? `${item.dose.morning}-${item.dose.afternoon}-${item.dose.night}` : item.timesPerDay ? `${item.timesPerDay} time(s) a day` : null,
    item.asNeeded ? "as needed" : null,
    item.durationDays ? `for ${item.durationDays} days` : null,
    item.instructions?.replace(/_/g, " "),
  ];
  return parts.filter(Boolean).join(", ") || "Dose not read";
}

export function PrescriptionItemRow({
  item,
  catalog,
  onChoose,
}: {
  item: PrescriptionItem;
  catalog: Medicine[];
  onChoose: (medicineId: number) => void;
}) {
  const doubtful = item.match.status !== "matched" || item.parseConfidence < 0.6;
  return (
    <div className={cn("grid gap-2 rounded-lg border bg-white p-3", doubtful ? "border-amber/50 bg-amber/5" : "border-slate-200")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-bold text-ink">{item.drugName}</h3>
        <span className={cn("rounded-full px-2 py-1 text-xs font-bold", doubtful ? "bg-amber/20 text-amber" : "bg-mint/10 text-mint")}>
          {item.match.status === "no_match" ? "Not found" : `${item.match.score}% match`}
        </span>
      </div>
      <p className="text-sm text-slate-600">{describeDose(item)}</p>
      <p className="text-xs text-slate-400">Read as: {item.rawLine}</p>
      {item.medicine && !doubtful && (
        <Link to={`/medicine/${item.medicine.id}`} className="focus-ring rounded text-sm font-semibold text-mint">
          Compare {item.medicine.medicineName}
          {item.medicine.lowestPrice !== null && ` from ${formatCurrency(item.medicine.lowestPrice)}`}
        </Link>
      )}
      {item.match.status !== "matched" && (
        <div className="flex flex-wrap gap-2">
          <select
            className="focus-ring min-h-10 flex-1 rounded-md border border-slate-200 bg-white px-3 text-sm"
            aria-label={`Choose the correct medicine for ${item.drugName}`}
            value=""
            onChange={(e) => e.target.value && onChoose(Number(e.target.value))}
          >
            <option value="">Choose the correct medicine</option>
            {catalog.map((m) => (
              <option key={m.id} value={m.id}>
                {m.medicineName} ({m.brandName})
              </option>
            ))}
          </select>
          {item.match.medicineId !== null && (
            <Button variant="secondary" onClick={() => onChoose(item.match.medicineId!)}>
              Confirm {item.match.medicineName}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
