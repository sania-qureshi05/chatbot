import { z } from "zod";

export const createStaffSchema = z.object({
  name: z.string().trim().min(1, "Name is required.").max(80),
  email: z.string().trim().email("Enter a valid email."),
  role: z.enum(["OWNER", "MANAGER", "CASHIER", "WAITER", "KITCHEN"]),
});

export const setStaffActiveSchema = z.object({
  isActive: z.boolean(),
});
