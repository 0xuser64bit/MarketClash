"use client";

import { useId } from "react";

export interface SegmentedOption<T extends string> {
  readonly value: T;
  readonly label: string;
}

/**
 * A choice among a few options, all visible at once: a radio group drawn as joined
 * segments. The checked segment takes an ink border; nothing is coloured.
 */
export function Segmented<T extends string>({
  legend,
  options,
  value,
  onChange,
  disabled = false,
  hint,
}: {
  legend: string;
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
  /** One line under the control, e.g. what the current choice means. */
  hint?: string;
}) {
  const name = useId();
  const hintId = `${name}-hint`;
  return (
    <fieldset
      disabled={disabled}
      aria-describedby={hint ? hintId : undefined}
      className="flex min-w-0 flex-col gap-2"
    >
      <legend className="caps mb-2">{legend}</legend>
      {/* Too many to fit (narrow screens) scroll sideways rather than wrap a label. */}
      <div className="flex overflow-x-auto">
        {options.map((option) => (
          <label
            key={option.value}
            className="relative -ml-px flex h-10 min-w-max flex-[1_0_0] cursor-pointer items-center justify-center border border-line-strong px-3 text-sm whitespace-nowrap text-ink-2 transition-colors select-none first:ml-0 first:rounded-l-sm last:rounded-r-sm hover:text-ink has-checked:z-10 has-checked:border-ink has-checked:bg-raised has-checked:text-ink has-disabled:cursor-not-allowed has-disabled:opacity-45 has-focus-visible:z-20 has-focus-visible:outline-2 has-focus-visible:-outline-offset-4 has-focus-visible:outline-paper"
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
      {hint && (
        <p id={hintId} className="text-xs leading-relaxed text-ink-3">
          {hint}
        </p>
      )}
    </fieldset>
  );
}
