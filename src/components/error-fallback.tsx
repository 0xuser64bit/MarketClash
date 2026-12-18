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
    <div role="alert" className="flex flex-col items-start gap-3">
      <h2 className="text-2xl font-semibold">Something went wrong.</h2>
      <p className="text-foreground/70">
        The error was logged. You can try again.
      </p>
      {digest && (
        <p className="text-sm text-foreground/60">
          Reference: <code className="font-mono">{digest}</code>
        </p>
      )}
      <button
        type="button"
        onClick={retry}
        className="rounded-md border border-foreground/20 px-4 py-2 hover:bg-foreground/10 focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        Try again
      </button>
    </div>
  );
}
