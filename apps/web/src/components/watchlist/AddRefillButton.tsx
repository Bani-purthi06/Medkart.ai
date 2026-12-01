import { CalendarClock } from "lucide-react";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { errorMessage } from "@/api/client";
import { saveRefill } from "@/api/watchlist";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { useUiStore } from "@/store/uiStore";

const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

export function AddRefillButton({ medicineId }: { medicineId: number }) {
  const [open, setOpen] = useState(false);
  const [intervalDays, setIntervalDays] = useState("30");
  const [nextOn, setNextOn] = useState(inDays(30));
  const addToast = useUiStore((state) => state.addToast);
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: () => saveRefill({ medicineId, intervalDays: Number(intervalDays), nextReminderOn: nextOn }),
    onSuccess: () => {
      setOpen(false);
      addToast({ tone: "success", message: "Refill reminder saved" });
      queryClient.invalidateQueries({ queryKey: ["refills"] });
    },
    onError: (error) => addToast({ tone: "error", message: errorMessage(error) }),
  });

  return (
    <>
      <Button variant="secondary" icon={<CalendarClock className="size-4" />} onClick={() => setOpen(true)}>
        Refill reminder
      </Button>
      <Modal open={open} title="Set a refill reminder" onClose={() => setOpen(false)}>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            save.mutate();
          }}
        >
          <label className="grid gap-1 text-sm font-semibold">
            Repeat every (days)
            <Input type="number" min={1} max={365} required value={intervalDays} onChange={(e) => setIntervalDays(e.target.value)} />
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            First reminder on
            <Input type="date" required value={nextOn} onChange={(e) => setNextOn(e.target.value)} />
          </label>
          <div className="flex justify-end">
            <Button type="submit" disabled={save.isPending}>
              Save reminder
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
