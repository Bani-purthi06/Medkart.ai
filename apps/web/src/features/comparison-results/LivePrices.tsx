import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { API_BASE } from "@/api/client";
import { Button } from "@/components/ui/Button";
import { useAuthStore } from "@/store/authStore";

function streamUrl() {
  const url = new URL(`${API_BASE}/compare/stream`, window.location.origin);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  return url.toString();
}

// Streams live results over WebSocket; each pharmacy is reported as soon as it answers.
export function LivePrices({ medicineId, medicineName }: { medicineId: number; medicineName: string }) {
  const [lines, setLines] = useState<string[]>([]);
  const [running, setRunning] = useState(false);
  const socket = useRef<WebSocket | null>(null);
  const queryClient = useQueryClient();

  useEffect(() => () => socket.current?.close(), []);

  function start() {
    setLines([]);
    setRunning(true);
    const ws = new WebSocket(streamUrl());
    socket.current = ws;
    const add = (line: string) => setLines((current) => [...current, line]);
    ws.onopen = () => ws.send(JSON.stringify({ type: "auth", token: useAuthStore.getState().token }));
    ws.onerror = () => add("Could not connect for live prices.");
    ws.onclose = () => setRunning(false);
    ws.onmessage = (message) => {
      const event = JSON.parse(String(message.data));
      if (event.type === "ready") ws.send(JSON.stringify({ type: "compare", query: medicineName }));
      if (event.type === "platform") add(`${event.outcome.platform}: ${event.outcome.status.replace("_", " ")}`);
      if (event.type === "error") add(event.message);
      if (event.type === "done") {
        add(event.live ? "Live check finished." : "Showing stored prices. Live fetching is switched off on the server.");
        queryClient.invalidateQueries({ queryKey: ["medicine", String(medicineId)] });
        ws.close();
      }
    };
  }

  return (
    <div className="flex flex-wrap items-center gap-3 text-sm text-slate-600">
      <Button variant="secondary" disabled={running} onClick={start} icon={<RefreshCw className={running ? "size-4 animate-spin" : "size-4"} />}>
        {running ? "Checking" : "Check live prices"}
      </Button>
      <span aria-live="polite">{lines.join(" · ")}</span>
    </div>
  );
}
