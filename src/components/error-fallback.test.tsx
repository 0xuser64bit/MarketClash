import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { logger } from "@/lib/logger";
import { ErrorFallback } from "./error-fallback";

describe("ErrorFallback", () => {
  it("shows the digest, logs the error once and retries on request", () => {
    const logError = vi.spyOn(logger, "error").mockImplementation(() => {});
    const retry = vi.fn();
    const error = Object.assign(new Error("secret internal detail"), {
      digest: "d1g3st",
    });

    render(<ErrorFallback error={error} retry={retry} boundary="segment" />);

    expect(screen.getByRole("alert")).toHaveTextContent("Reference: d1g3st");
    expect(
      screen.queryByText(/secret internal detail/),
    ).not.toBeInTheDocument();
    expect(logError).toHaveBeenCalledTimes(1);
    expect(logError.mock.calls[0]?.[1]).toMatchObject({
      boundary: "segment",
      digest: "d1g3st",
      err: { message: "secret internal detail" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalledTimes(1);
  });
});
