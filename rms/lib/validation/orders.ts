import { z } from "zod";

const orderItemInputSchema = z.object({
  menuItemId: z.string().min(1),
  variantId: z.string().min(1).optional(),
  modifierIds: z.array(z.string().min(1)).default([]),
  quantity: z.number().int().min(1).max(50),
  notes: z.string().trim().max(200).optional(),
});

export const createOrderSchema = z
  .object({
    orderType: z.enum(["DINE_IN", "TAKEAWAY"]),
    tableId: z.string().min(1).optional(),
    items: z.array(orderItemInputSchema).min(1, "Add at least one item."),
    notes: z.string().trim().max(500).optional(),
  })
  .refine((data) => (data.orderType === "DINE_IN" ? !!data.tableId : true), {
    message: "A table is required for dine-in orders.",
    path: ["tableId"],
  })
  .refine((data) => (data.orderType === "TAKEAWAY" ? !data.tableId : true), {
    message: "Takeaway orders must not have a table.",
    path: ["tableId"],
  });

export const updateOrderItemsSchema = z.object({
  items: z.array(orderItemInputSchema).min(1, "An order must have at least one item."),
});

export const cancelOrderSchema = z.object({
  reason: z.string().trim().min(3, "A reason is required (min 3 characters)."),
});

export const holdOrderSchema = z.object({
  reason: z.string().trim().min(3, "A reason is required (min 3 characters)."),
});

export const listOrdersQuerySchema = z.object({
  status: z
    .enum(["NEW", "CONFIRMED", "PREPARING", "READY", "SERVED", "COMPLETED", "CANCELLED", "HELD", "ACTIVE"])
    .optional(),
  orderType: z.enum(["DINE_IN", "TAKEAWAY"]).optional(),
  source: z.enum(["POS", "ZOMATO", "SWIGGY"]).optional(),
  paymentMethod: z.enum(["CASH", "CARD", "UPI", "OTHER", "UNPAID"]).optional(),
  dateFrom: z.iso.datetime({ offset: true }).optional(),
  dateTo: z.iso.datetime({ offset: true }).optional(),
});

export const applyDiscountSchema = z
  .object({
    discountType: z.enum(["PERCENTAGE", "FIXED"]).nullable(),
    discountValue: z.number().positive().nullable(),
    reason: z.string().trim().min(3).optional(),
  })
  .refine((data) => (data.discountType === null ? data.discountValue === null : data.discountValue !== null), {
    message: "A discount value is required when a discount type is set.",
    path: ["discountValue"],
  });
