/** The single status-color mapping 07-ui-ux-system.md calls for ("identical
 * everywhere a status appears"). Covers Table/Order/Payment statuses in one map,
 * keyed by the raw enum string — safe since none of those enums share a value.
 * Colors ported from rms-demo.jsx's STATUS object (a UX detail the demo wins on);
 * the semantic category each maps to (success/warning/danger/info/muted) matches
 * 07's Status Color Mapping table. Never color-only — every pill carries its label. */
export type StatusToken = {
  bg: string;
  fg: string;
  label: string;
  strikethrough?: boolean;
};

export const STATUS: Record<string, StatusToken> = {
  // Table
  AVAILABLE: { bg: "#DCFCE7", fg: "#166534", label: "Available" },
  OCCUPIED: { bg: "#FEE2E2", fg: "#991B1B", label: "Occupied" },
  RESERVED: { bg: "#DBEAFE", fg: "#1E40AF", label: "Reserved" },
  BILLING: { bg: "#FEF3C7", fg: "#92400E", label: "Billing" },

  // Order (and shared OrderItem status subset)
  NEW: { bg: "#E2E8F0", fg: "#334155", label: "New" },
  CONFIRMED: { bg: "#DBEAFE", fg: "#1E40AF", label: "Confirmed" },
  PREPARING: { bg: "#FEF3C7", fg: "#92400E", label: "Preparing" },
  READY: { bg: "#DCFCE7", fg: "#166534", label: "Ready" },
  SERVED: { bg: "#DCFCE7", fg: "#166534", label: "Served" },
  COMPLETED: { bg: "#E2E8F0", fg: "#475569", label: "Completed" },
  CANCELLED: { bg: "#FEE2E2", fg: "#991B1B", label: "Cancelled", strikethrough: true },
  HELD: { bg: "#F3E8FF", fg: "#6B21A8", label: "Held" },

  // Payment
  PENDING: { bg: "#FEF3C7", fg: "#92400E", label: "Pending" },
  PARTIALLY_PAID: { bg: "#FEF3C7", fg: "#92400E", label: "Partially paid" },
  PAID: { bg: "#DCFCE7", fg: "#166534", label: "Paid" },
  REFUNDED: { bg: "#FEE2E2", fg: "#991B1B", label: "Refunded" },
  FAILED: { bg: "#FEE2E2", fg: "#991B1B", label: "Failed" },
};

export function getStatusToken(status: string): StatusToken {
  return STATUS[status] ?? { bg: "#E2E8F0", fg: "#334155", label: status };
}
