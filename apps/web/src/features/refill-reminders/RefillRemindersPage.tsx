import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { errorMessage } from "@/api/client";
import { deleteRefill, getRefills, updateRefill } from "@/api/watchlist";
import { PageContainer } from "@/components/layout/PageContainer";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { useUiStore } from "@/store/uiStore";
import { formatDate } from "@/utils/format";

export function RefillRemindersPage() {
  const { data = [], isLoading } = useQuery({ queryKey: ["refills"], queryFn: getRefills });
  const queryClient = useQueryClient();
  const addToast = useUiStore((state) => state.addToast);
  const change = useMutation({
    mutationFn: (action: () => Promise<void>) => action(),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["refills"] }),
    onError: (error) => addToast({ tone: "error", message: errorMessage(error) }),
  });

  return (
    <PageContainer narrow>
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-orange-600">Never run out</p>
      <h1 className="mb-5 mt-2 text-3xl font-black text-ink">Refill reminders</h1>
      {isLoading ? (
        <Skeleton className="h-64" />
      ) : data.length ? (
        <div className="grid gap-3">
          {data.map((r) => (
            <Card key={r.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <Link to={`/medicine/${r.medicineId}`} className="focus-ring rounded font-bold text-ink">
                  {r.medicineName}
                </Link>
                <p className="text-sm text-slate-500">
                  Every {r.intervalDays} days · {r.isActive ? `next on ${formatDate(r.nextReminderOn)}` : "paused"}
                </p>
              </div>
              <div className="flex gap-2">
                <Button variant="secondary" onClick={() => change.mutate(() => updateRefill(r.id, { isActive: !r.isActive }))}>
                  {r.isActive ? "Pause" : "Resume"}
                </Button>
                <Button variant="ghost" className="text-coral" onClick={() => change.mutate(() => deleteRefill(r.id))}>
                  Delete
                </Button>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="p-8 text-center text-slate-500">
          No reminders yet. Open a medicine from{" "}
          <Link to="/search" className="font-semibold text-mint">
            search
          </Link>{" "}
          and choose "Refill reminder".
        </Card>
      )}
    </PageContainer>
  );
}
