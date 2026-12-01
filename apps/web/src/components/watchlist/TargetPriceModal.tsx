import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";

export function TargetPriceModal({
  open,
  currentPrice,
  onClose,
  onSave,
}: {
  open: boolean;
  currentPrice: number;
  onClose: () => void;
  onSave: (targetPrice: number) => void;
}) {
  const [target, setTarget] = useState(String(Math.max(1, Math.round(currentPrice * 0.9))));
  return (
    <Modal open={open} title="Set target price" onClose={onClose}>
      <form
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          onSave(Number(target));
        }}
      >
        <label className="grid gap-1 text-sm font-semibold">
          Alert me when the price is at or below
          <Input value={target} onChange={(event) => setTarget(event.target.value)} type="number" min={1} step="0.01" required />
        </label>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit">Save target</Button>
        </div>
      </form>
    </Modal>
  );
}
