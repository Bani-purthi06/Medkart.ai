import { Link } from "react-router-dom";
import type { Substitute } from "@/types";
import { Card } from "@/components/ui/Card";
import { formatCurrency } from "@/utils/format";

export function GenericSubstituteCard({ substitute }: { substitute: Substitute }) {
  return (
    <Link to={`/medicine/${substitute.medicine.id}`} className="focus-ring block rounded-lg">
      <Card className="h-full p-4 hover:-translate-y-1 hover:shadow-soft">
        <h3 className="font-bold text-ink">{substitute.medicine.medicineName}</h3>
        <p className="text-sm text-slate-500">{substitute.medicine.manufacturer}</p>
        <p className="mt-2 text-lg font-black text-mint">
          {substitute.savingsPct}% cheaper
          <span className="ml-2 text-sm font-semibold text-slate-500">{formatCurrency(substitute.unitPrice)}/unit</span>
        </p>
        <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
          <div>
            <span className="block text-slate-500">Trust score</span>
            <strong>{substitute.trustScore}/100</strong>
          </div>
          <div>
            <span className="block text-slate-500">Salt match</span>
            <strong>{substitute.saltMatchPct}%</strong>
          </div>
        </div>
        <p className="mt-3 text-xs text-slate-500">{substitute.explanation}</p>
      </Card>
    </Link>
  );
}
