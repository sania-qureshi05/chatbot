import type { ApiErrorCode } from "@/lib/http";

/** A typed error any service function can throw, carrying the ApiErrorCode its route
 * handler should map to. Route handlers catch this once (see lib/http's apiError) and
 * translate — services never import next/server or construct a Response themselves. */
export class ServiceError extends Error {
  constructor(
    public code: ApiErrorCode,
    message: string,
    public fields?: Record<string, string>,
  ) {
    super(message);
    this.name = "ServiceError";
  }
}
