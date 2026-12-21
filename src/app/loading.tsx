import { PageLoader } from "@/components/site/page-loader";

export default function Loading() {
  // The loader covers this main only: the header and footer stay put, so a route
  // change reads as the page loading, not the site reloading.
  return (
    <main className="relative flex flex-1 flex-col">
      <PageLoader label="Loading…" />
    </main>
  );
}
