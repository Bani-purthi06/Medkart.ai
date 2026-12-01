import type { Anomaly } from "@/types";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { formatCurrency, formatDate } from "@/utils/format";

export function AnomalyMonitorPanel({
  anomalies,
  onReview,
}: {
  anomalies: Anomaly[];
  onReview: (id: number, status: "confirmed" | "dismissed") => void;
}) {
  if (!anomalies.length) return <Card className="p-5 text-sm text-slate-500">Nothing in this list.</Card>;
  return (
    <div className="grid gap-3">
      {anomalies.map((a) => (
        <Card key={a.id} className="p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-ink">
              {a.medicine} on {a.platform} at {formatCurrency(a.sellingPrice)}
            </span>
            <span className="text-sm font-bold text-coral">
              {a.aboveCeiling ? "Above ceiling · " : ""}score {Math.round(a.score)}
            </span>
          </div>
          <p className="mt-2 text-sm text-slate-600">{a.explanation}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="mr-auto text-xs text-slate-400">Detected {formatDate(a.detectedAt)}</span>
            {a.status !== "confirmed" && <Button onClick={() => onReview(a.id, "confirmed")}>Confirm</Button>}
            {a.status !== "dismissed" && (
              <Button variant="secondary" onClick={() => onReview(a.id, "dismissed")}>
                Dismiss
              </Button>
            )}
          </div>
        </Card>
      ))}
    </div>
  );
}
