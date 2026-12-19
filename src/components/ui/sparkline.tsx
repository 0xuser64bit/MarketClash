/**
 * A price line with no axes: the shape of the last few seconds. Real data only; it draws
 * nothing until there are two points.
 */
export function Sparkline({
  points,
  color,
  width = 72,
  height = 20,
  className = "",
}: {
  points: readonly number[];
  color: string;
  width?: number;
  height?: number;
  className?: string;
}) {
  if (points.length < 2) {
    return (
      <svg aria-hidden width={width} height={height} className={className} />
    );
  }
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const step = width / (points.length - 1);
  const pad = 1.5;
  const path = points
    .map((p, i) => {
      const x = i * step;
      // A flat series sits on the middle line rather than the floor.
      const y =
        max === min
          ? height / 2
          : pad + (height - pad * 2) * (1 - (p - min) / span);
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join("");
  return (
    <svg
      aria-hidden
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={className}
    >
      <path
        d={path}
        fill="none"
        stroke={color}
        strokeWidth="1.25"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}
