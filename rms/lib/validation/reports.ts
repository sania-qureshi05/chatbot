import { z } from "zod";

export const reportRangeQuerySchema = z.object({
  days: z.coerce.number().int().refine((v) => [1, 7, 14, 30].includes(v), "Invalid range.").default(7),
});
