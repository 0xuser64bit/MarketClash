"use client";

// global-error replaces the root layout, so it must load global styles itself.
import "./globals.css";
import { ErrorFallback } from "@/components/error-fallback";

export default function GlobalError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col font-sans">
        <title>Market Clash: error</title>
        <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-6 py-24">
          <ErrorFallback error={error} retry={retry} boundary="global" />
        </main>
      </body>
    </html>
  );
}
