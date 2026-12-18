import type { Instrumentation } from "next";
import { getErrorDigest, serializeError } from "@/lib/errors";
import { logger } from "@/lib/logger";

/**
 * Structured log for every server-side error Next.js captures. Request headers are
 * deliberately omitted: they can carry cookies and authorization values.
 */
export const onRequestError: Instrumentation.onRequestError = (
  error,
  request,
  context,
) => {
  logger.error("Unhandled server error", {
    digest: getErrorDigest(error),
    err: serializeError(error),
    method: request.method,
    path: request.path,
    routePath: context.routePath,
    routeType: context.routeType,
  });
};
