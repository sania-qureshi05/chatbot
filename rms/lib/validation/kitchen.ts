import { z } from "zod";

export const orderItemStatusSchema = z.object({
  status: z.enum(["PREPARING", "READY"]),
});
