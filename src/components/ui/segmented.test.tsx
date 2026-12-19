import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { Segmented } from "./segmented";

const OPTIONS = [
  { value: "10", label: "10 s" },
  { value: "20", label: "20 s" },
] as const;

function Harness({ disabled = false }: { disabled?: boolean }) {
  const [value, setValue] = useState<"10" | "20">("20");
  return (
    <Segmented
      legend="Price window"
      options={OPTIONS}
      value={value}
      onChange={setValue}
      disabled={disabled}
      hint={`Chosen: ${value}`}
    />
  );
}

describe("Segmented", () => {
  it("is a named radio group that reports the chosen value", () => {
    render(<Harness />);
    expect(
      screen.getByRole("group", { name: "Price window" }),
    ).toHaveAccessibleDescription("Chosen: 20");
    expect(screen.getByRole("radio", { name: "20 s" })).toBeChecked();

    fireEvent.click(screen.getByRole("radio", { name: "10 s" }));
    expect(screen.getByRole("radio", { name: "10 s" })).toBeChecked();
    expect(screen.getByText("Chosen: 10")).toBeInTheDocument();
  });

  it("disables every option at once", () => {
    render(<Harness disabled />);
    for (const radio of screen.getAllByRole("radio"))
      expect(radio).toBeDisabled();
  });
});
