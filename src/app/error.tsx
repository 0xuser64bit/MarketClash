"use client";

import { ErrorFallback } from "@/components/error-fallback";

export default function SegmentError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return (
    <main className="shell flex flex-1 flex-col justify-center py-24">
      <ErrorFallback error={error} retry={retry} boundary="segment" />
    </main>
  );
}
