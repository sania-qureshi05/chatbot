import type { OrderStatus, OrderSource } from "@/lib/generated/prisma/enums";

/** No real Zomato/Swiggy partner integration exists yet — POS-partner approval is
 * the actual critical path for this milestone, not code (per
 * 11-development-roadmap.md's M9.5 entry). This is a mock sync point, deliberately
 * hooked into the same order-status-transition functions every order already goes
 * through (send-to-kitchen, kitchen item advances, serve) rather than a separate
 * webhook-specific code path — once a real partner API exists, only this function's
 * body needs to change, not every call site. */
export function syncOrderStatusToChannel(params: {
  source: OrderSource;
  externalOrderId: string | null;
  status: OrderStatus;
}) {
  if (params.source === "POS" || !params.externalOrderId) return;
  console.log(`[channel-sync mock] ${params.source} order ${params.externalOrderId} -> ${params.status}`);
}
