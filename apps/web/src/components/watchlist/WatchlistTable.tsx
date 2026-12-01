import { Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import type { WatchlistItem } from "@/types";
import { Button } from "@/components/ui/Button";
import { Table } from "@/components/ui/Table";
import { formatCurrency, formatDate } from "@/utils/format";
import { TargetPriceModal } from "./TargetPriceModal";

export function WatchlistTable({
  items,
  onSave,
  onRemove,
}: {
  items: WatchlistItem[];
  onSave: (id: number, targetPrice: number) => void;
  onRemove: (id: number) => void;
}) {
  const [editing, setEditing] = useState<WatchlistItem | null>(null);
  const gap = (item: WatchlistItem) => (item.currentPrice === null ? Infinity : item.currentPrice - item.targetPrice);
  const sorted = [...items].sort((a, b) => gap(a) - gap(b));

  return (
    <>
      <Table>
        <thead>
          <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
            <th className="px-4 py-3">Medicine</th>
            <th className="px-4 py-3">Current</th>
            <th className="px-4 py-3">Target</th>
            <th className="px-4 py-3">Difference</th>
            <th className="px-4 py-3">Created</th>
            <th className="px-4 py-3">Actions</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((item) => {
            const diff = gap(item);
            return (
              <tr key={item.id} className="border-b border-slate-100">
                <td className="px-4 py-4 font-semibold text-ink">
                  <Link to={`/medicine/${item.medicineId}`} className="focus-ring rounded">
                    {item.medicine.medicineName}
                  </Link>
                </td>
                <td className="px-4 py-4">{item.currentPrice === null ? "No price" : formatCurrency(item.currentPrice)}</td>
                <td className="px-4 py-4">{formatCurrency(item.targetPrice)}</td>
                <td className={diff <= 0 ? "px-4 py-4 font-bold text-mint" : "px-4 py-4 font-bold text-coral"}>
                  {diff === Infinity ? "-" : diff <= 0 ? "At or below target" : `${formatCurrency(diff)} above`}
                </td>
                <td className="px-4 py-4 text-slate-500">{formatDate(item.createdAt)}</td>
                <td className="flex gap-2 px-4 py-4">
                  <Button variant="secondary" className="size-9 px-0" aria-label="Edit target price" onClick={() => setEditing(item)}>
                    <Pencil className="size-4" />
                  </Button>
                  <Button variant="ghost" className="size-9 px-0 text-coral" aria-label="Remove from watchlist" onClick={() => onRemove(item.id)}>
                    <Trash2 className="size-4" />
                  </Button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </Table>
      {editing && (
        <TargetPriceModal
          open
          currentPrice={editing.currentPrice ?? editing.targetPrice}
          onClose={() => setEditing(null)}
          onSave={(target) => {
            onSave(editing.id, target);
            setEditing(null);
          }}
        />
      )}
    </>
  );
}
