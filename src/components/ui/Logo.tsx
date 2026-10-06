const ASPECT = 388 / 132;

export function Logo({
  className = "h-10",
  mark = false,
  inverted = false,
  priority = false,
}: {
  className?: string;
  mark?: boolean;
  inverted?: boolean;
  priority?: boolean;
}) {
  const src = mark ? "/logo-mark.png" : "/logo.png";
  const height = 132;
  const width = mark ? 132 : Math.round(132 * ASPECT);

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      width={width}
      height={height}
      alt="WEAVER'S — The Artist of Yarn"
      className={`w-auto object-contain ${inverted ? "brightness-0 invert" : ""} ${className}`}
      fetchPriority={priority ? "high" : undefined}
      loading={priority ? "eager" : "lazy"}
    />
  );
}
