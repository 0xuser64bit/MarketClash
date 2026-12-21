"use client";

import { useEffect } from "react";
import { getErrorDigest, serializeError } from "@/lib/errors";
import { logger } from "@/lib/logger";

interface ErrorFallbackProps {
  error: unknown;
  retry: () => void;
  boundary: "segment" | "global";
}

/**
 * Shared fallback for Next.js error boundaries. Shows no error details to the user:
 * only the digest, which matches the server-side log record.
 */
export function ErrorFallback({ error, retry, boundary }: ErrorFallbackProps) {
  const digest = getErrorDigest(error);

  useEffect(() => {
    logger.error("Unhandled render error", {
      boundary,
      digest,
      err: serializeError(error),
    });
  }, [boundary, digest, error]);

  return (
    <div role="alert" className="flex flex-col items-start gap-5">
      <p className="caps">Error</p>
      <h2 className="font-serif text-4xl leading-tight text-ink">
        Something went wrong.
      </h2>
      <p className="max-w-prose text-ink-2">
        This page failed to draw. Your cards, stakes and matches live onchain
        and are unaffected. The error was logged.
      </p>
      {digest && (
        <p className="text-sm text-ink-3">
          Reference: <code className="figure text-ink-2">{digest}</code>
        </p>
      )}
      <button
        type="button"
        onClick={retry}
        className="inline-flex h-10 items-center rounded-sm bg-action px-4 text-sm font-medium text-action-ink transition-colors hover:bg-action-hover"
      >
        Try again
      </button>
    </div>
  );
}
