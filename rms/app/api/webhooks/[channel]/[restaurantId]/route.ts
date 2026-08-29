import type { NextRequest } from "next/server";
import { apiOk, apiError, apiErrorFromUnknown, zodFieldErrors } from "@/lib/http";
import { aggregatorWebhookSchema } from "@/lib/validation/aggregator";
import { verifyWebhookSignature, ingestAggregatorOrder } from "@/lib/services/aggregator";

/** A real aggregator webhook carries no session cookie — each restaurant/outlet gets
 * its own webhook URL (the `restaurantId` segment) with delivery authenticated by an
 * HMAC signature instead, matching how most delivery/payment platforms scope
 * per-merchant webhooks. `[channel]` folds Zomato and Swiggy into one route file per
 * 11-development-roadmap.md's "or a single /api/webhooks/{channel}" option, since
 * both channels share identical ingestion logic (see ingestAggregatorOrder). */
export async function POST(
  request: NextRequest,
  ctx: RouteContext<"/api/webhooks/[channel]/[restaurantId]">,
) {
  const { channel: channelParam, restaurantId } = await ctx.params;
  const channel = channelParam.toUpperCase();
  if (channel !== "ZOMATO" && channel !== "SWIGGY") {
    return apiError("VALIDATION_ERROR", "Unknown channel.");
  }

  const rawBody = await request.text();
  const signature = request.headers.get("x-webhook-signature");
  if (!verifyWebhookSignature(channel, rawBody, signature)) {
    return apiError("UNAUTHENTICATED", "Invalid or missing webhook signature.");
  }

  let body: unknown = null;
  try {
    body = rawBody ? JSON.parse(rawBody) : null;
  } catch {
    return apiError("VALIDATION_ERROR", "Invalid JSON body.");
  }
  const parsed = aggregatorWebhookSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid request.", zodFieldErrors(parsed.error));
  }

  try {
    const { order, deduped } = await ingestAggregatorOrder({
      restaurantId,
      channel,
      payload: parsed.data,
    });
    return apiOk({ data: order, deduped }, deduped ? 200 : 201);
  } catch (err) {
    return apiErrorFromUnknown(err);
  }
}
