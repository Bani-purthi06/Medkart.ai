import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { errorMessage } from "@/api/client";
import { getWatchlist, removeFromWatchlist, updateTarget } from "@/api/watchlist";
import { useUiStore } from "@/store/uiStore";

export function useWatchlist() {
  const queryClient = useQueryClient();
  const addToast = useUiStore((state) => state.addToast);
  const query = useQuery({ queryKey: ["watchlist"], queryFn: getWatchlist });
  const done = (message: string) => () => {
    addToast({ tone: "success", message });
    queryClient.invalidateQueries({ queryKey: ["watchlist"] });
    queryClient.invalidateQueries({ queryKey: ["alerts"] });
  };
  const failed = (error: unknown) => addToast({ tone: "error", message: errorMessage(error) });
  const saveTarget = useMutation({
    mutationFn: (values: { id: number; targetPrice: number }) => updateTarget(values.id, values.targetPrice),
    onSuccess: done("Target price updated"),
    onError: failed,
  });
  const remove = useMutation({ mutationFn: removeFromWatchlist, onSuccess: done("Removed from watchlist"), onError: failed });
  return { ...query, saveTarget, remove };
}
