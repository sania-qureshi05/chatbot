import type { NextRequest } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { apiOk, apiError, apiErrorFromUnknown, zodFieldErrors } from "@/lib/http";
import { createOrderSchema, listOrdersQuerySchema } from "@/lib/validation/orders";
import { createOrder, listOrders } from "@/lib/services/orders";

export async function GET(request: NextRequest) {
  const auth = await requireRole(request, ["OWNER", "MANAGER", "CASHIER", "WAITER"]);
  if (!auth.ok) return auth.response;

  const parsedQuery = listOrdersQuerySchema.safeParse(
    Object.fromEntries(request.nextUrl.searchParams),
  );
  const filters = parsedQuery.success ? parsedQuery.data : {};

  const result = await listOrders(auth.session.restaurantId, {
    status: filters.status,
    orderType: filters.orderType,
    source: filters.source,
    paymentMethod: filters.paymentMethod,
    dateFrom: filters.dateFrom ? new Date(filters.dateFrom) : undefined,
    dateTo: filters.dateTo ? new Date(filters.dateTo) : undefined,
  });
  return apiOk({ data: result.orders, paymentModeTotals: result.paymentModeTotals });
}

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["OWNER", "MANAGER", "CASHIER", "WAITER"]);
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = createOrderSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid request.", zodFieldErrors(parsed.error));
  }

  try {
    const order = await createOrder({
      restaurantId: auth.session.restaurantId,
      actingUserId: auth.session.id,
      orderType: parsed.data.orderType,
      tableId: parsed.data.tableId,
      items: parsed.data.items,
      notes: parsed.data.notes,
    });
    return apiOk({ data: order }, 201);
  } catch (err) {
    return apiErrorFromUnknown(err);
  }
}
