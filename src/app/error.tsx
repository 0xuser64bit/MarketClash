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
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-6 py-24">
      <ErrorFallback error={error} retry={retry} boundary="segment" />
    </main>
  );
}
