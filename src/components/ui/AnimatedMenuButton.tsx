export function AnimatedMenuButton({
  open,
  onClick,
  label = "Menu",
  className = "",
}: {
  open: boolean;
  onClick: () => void;
  label?: string;
  className?: string;
}) {
  return (
    <button
      onClick={onClick}
      aria-label={open ? `Close ${label.toLowerCase()}` : `Open ${label.toLowerCase()}`}
      aria-expanded={open}
      className={`relative h-10 w-10 rounded-full surface surface-interactive focus-ring flex items-center justify-center shrink-0 ${className}`}
    >
      <span className="relative block h-3.5 w-4.5" style={{ width: "18px" }}>
        <span
          className={`absolute left-0 h-[1.5px] w-full rounded-full bg-ink transition-all duration-300 ease-out ${
            open ? "top-1/2 -translate-y-1/2 rotate-45" : "top-0"
          }`}
        />
        <span
          className={`absolute left-0 top-1/2 h-[1.5px] w-full -translate-y-1/2 rounded-full bg-ink transition-all duration-200 ease-out ${
            open ? "opacity-0 scale-x-0" : "opacity-100 scale-x-100"
          }`}
        />
        <span
          className={`absolute left-0 h-[1.5px] w-full rounded-full bg-ink transition-all duration-300 ease-out ${
            open ? "top-1/2 -translate-y-1/2 -rotate-45" : "top-full -translate-y-full"
          }`}
        />
      </span>
    </button>
  );
}
