import { NextResponse } from "next/server";
import type { ZodError } from "zod";
import { ServiceError } from "@/lib/serviceError";

export type ApiErrorCode =
  "VALIDATION_ERROR" | "UNAUTHENTICATED" | "FORBIDDEN" | "NOT_FOUND" | "CONFLICT" | "SERVER_ERROR";

const STATUS_BY_CODE: Record<ApiErrorCode, number> = {
  VALIDATION_ERROR: 400,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  SERVER_ERROR: 500,
};

/** Standard error shape from 10-api-architecture.md: { error: { code, message, fields? } }. */
export function apiError(code: ApiErrorCode, message: string, fields?: Record<string, string>) {
  return NextResponse.json(
    { error: { code, message, ...(fields ? { fields } : {}) } },
    {
      status: STATUS_BY_CODE[code],
    },
  );
}

export function apiOk<T>(data: T, status = 200) {
  return NextResponse.json(data, { status });
}

/** First error message per field, for the standard error shape's `fields` map. */
export function zodFieldErrors(error: ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_";
    if (!fields[key]) fields[key] = issue.message;
  }
  return fields;
}

/** Route handlers wrap their service call in try/catch and call this once, rather
 * than re-deriving status codes per error type at every call site. Rethrows anything
 * that isn't a ServiceError (e.g. a genuine bug) so it surfaces as a 500, not a
 * silently-swallowed 400. */
export function apiErrorFromUnknown(err: unknown) {
  if (err instanceof ServiceError) {
    return apiError(err.code, err.message, err.fields);
  }
  throw err;
}
