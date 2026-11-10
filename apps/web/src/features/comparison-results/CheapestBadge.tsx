import React from "react";

/**
 * CheapestBadge
 * Small highlight badge shown on the PlatformCard / PriceTable row
 * that currently has the lowest verified price for a medicine (FR-23).
 */

interface CheapestBadgeProps {
  /** Whether this specific platform result is the cheapest among all fetched results */
  isCheapest: boolean;
  /** Optional: how much cheaper this option is vs. the next best price, for a richer badge */
  savingsPercent?: number;
}

export const CheapestBadge: React.FC<CheapestBadgeProps> = ({
  isCheapest,
  savingsPercent,
}) => {
  if (!isCheapest) return null;

  return (
    <span
      role="status"
      aria-label="Cheapest option"
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "4px",
        backgroundColor: "#e6f4ea",
        color: "#1e7e34",
        border: "1px solid #b7e0c4",
        borderRadius: "999px",
        padding: "2px 10px",
        fontSize: "12px",
        fontWeight: 600,
        lineHeight: "18px",
        whiteSpace: "nowrap",
      }}
    >
      <span aria-hidden="true">✓</span>
      Cheapest
      {typeof savingsPercent === "number" && savingsPercent > 0 && (
        <span style={{ fontWeight: 500, opacity: 0.85 }}>
          &nbsp;&middot; {savingsPercent.toFixed(0)}% less
        </span>
      )}
    </span>
  );
};

export default CheapestBadge;
