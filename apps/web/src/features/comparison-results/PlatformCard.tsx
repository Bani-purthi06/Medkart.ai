import React from "react";
import { CheapestBadge } from "./CheapestBadge";

/**
 * PlatformCard
 * Renders a single pharmacy platform's price result within the comparison view.
 * Mirrors the `results[]` item shape returned by GET /api/v1/compare
 * (see docs/architecture/api-contracts.md) and surfaces AI-enrichment
 * signals: price anomaly (FR-17/18) and stock/delivery info (FR-22/23).
 */

export type PlatformName =
  | "1mg"
  | "pharmeasy"
  | "netmeds"
  | "truemeds"
  | "apollo24x7";

export interface AnomalyFlag {
  isAnomalous: boolean;
  deviationFromNppa: number; // e.g. 0.22 = 22% above NPPA ceiling
  explanation: string; // SHAP-derived plain-language explanation (FR-18)
}

export interface PlatformResult {
  platform: PlatformName;
  price: number;
  mrp: number;
  discount: number; // percentage
  deliveryEstimate: string; // e.g. "2 days"
  inStock: boolean;
  anomalyFlag?: AnomalyFlag;
  rankScore: number; // from ranking-service (FR-22)
  isStale?: boolean; // true if served from cache/seed fallback (NFR-5)
}

interface PlatformCardProps {
  result: PlatformResult;
  isCheapest: boolean;
  savingsPercent?: number;
  onViewDetails?: (platform: PlatformName) => void;
}

const PLATFORM_LABELS: Record<PlatformName, string> = {
  "1mg": "1mg",
  pharmeasy: "PharmEasy",
  netmeds: "Netmeds",
  truemeds: "Truemeds",
  apollo24x7: "Apollo 24/7",
};

export const PlatformCard: React.FC<PlatformCardProps> = ({
  result,
  isCheapest,
  savingsPercent,
  onViewDetails,
}) => {
  const {
    platform,
    price,
    mrp,
    discount,
    deliveryEstimate,
    inStock,
    anomalyFlag,
    isStale,
  } = result;

  return (
    <div
      style={{
        border: isCheapest ? "2px solid #1e7e34" : "1px solid #d9d9d9",
        borderRadius: "10px",
        padding: "14px 16px",
        display: "flex",
        flexDirection: "column",
        gap: "8px",
        backgroundColor: "#ffffff",
        opacity: inStock ? 1 : 0.6,
        position: "relative",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span style={{ fontWeight: 600, fontSize: "15px" }}>
          {PLATFORM_LABELS[platform]}
        </span>
        <CheapestBadge isCheapest={isCheapest} savingsPercent={savingsPercent} />
      </div>

      <div style={{ display: "flex", alignItems: "baseline", gap: "8px" }}>
        <span style={{ fontSize: "20px", fontWeight: 700 }}>
          ₹{price.toFixed(2)}
        </span>
        {mrp > price && (
          <span style={{ fontSize: "13px", color: "#888", textDecoration: "line-through" }}>
            ₹{mrp.toFixed(2)}
          </span>
        )}
        {discount > 0 && (
          <span style={{ fontSize: "12px", color: "#1e7e34", fontWeight: 600 }}>
            {discount}% off
          </span>
        )}
      </div>

      <div style={{ fontSize: "12.5px", color: "#555" }}>
        {inStock ? `Delivery in ${deliveryEstimate}` : "Out of stock"}
        {isStale && (
          <span style={{ marginLeft: "6px", color: "#a15c00" }}>
            &middot; showing last known price
          </span>
        )}
      </div>

      {anomalyFlag?.isAnomalous && (
        <div
          role="alert"
          style={{
            fontSize: "12.5px",
            backgroundColor: "#fdecea",
            color: "#a31515",
            border: "1px solid #f5c2c0",
            borderRadius: "6px",
            padding: "6px 8px",
            lineHeight: "16px",
          }}
        >
          <strong>Price anomaly:</strong> {(anomalyFlag.deviationFromNppa * 100).toFixed(0)}%
          above NPPA ceiling. {anomalyFlag.explanation}
        </div>
      )}

      {onViewDetails && (
        <button
          onClick={() => onViewDetails(platform)}
          style={{
            marginTop: "4px",
            alignSelf: "flex-start",
            background: "none",
            border: "none",
            color: "#0d6efd",
            fontSize: "12.5px",
            cursor: "pointer",
            padding: 0,
          }}
        >
          View details
        </button>
      )}
    </div>
  );
};

export default PlatformCard;
