import { BellPlus } from "lucide-react";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { errorMessage } from "@/api/client";
import { addToWatchlist, getWatchlist } from "@/api/watchlist";
import { Button } from "@/components/ui/Button";
import { useUiStore } from "@/store/uiStore";
import { TargetPriceModal } from "./TargetPriceModal";

export function AddToWatchlistButton({ medicineId, currentPrice }: { medicineId: number; currentPrice: number }) {
  const [open, setOpen] = useState(false);
  const addToast = useUiStore((state) => state.addToast);
  const queryClient = useQueryClient();
  const { data = [] } = useQuery({ queryKey: ["watchlist"], queryFn: getWatchlist });
  const tracked = data.some((item) => item.medicineId === medicineId);
  const save = useMutation({
    mutationFn: (target: number) => addToWatchlist(medicineId, target),
    onSuccess: () => {
      setOpen(false);
      addToast({ tone: "success", message: "Price tracking saved" });
      queryClient.invalidateQueries({ queryKey: ["watchlist"] });
      queryClient.invalidateQueries({ queryKey: ["alerts"] });
    },
    onError: (error) => addToast({ tone: "error", message: errorMessage(error) }),
  });

  return (
    <>
      <Button variant={tracked ? "secondary" : "primary"} icon={<BellPlus className="size-4" />} onClick={() => setOpen(true)}>
        {tracked ? "Tracked" : "Track price"}
      </Button>
      <TargetPriceModal open={open} currentPrice={currentPrice} onClose={() => setOpen(false)} onSave={(target) => save.mutate(target)} />
    </>
  );
}
