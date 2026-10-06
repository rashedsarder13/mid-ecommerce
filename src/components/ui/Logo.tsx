import { BRAND } from "@/lib/brand";
import { LOGO_ART, LOGO_COLORS } from "@/lib/logo-art";

/**
 * Sutora logo as inline SVG: no network image, no fonts, no <defs>/ids (so several logos can
 * share a page). Server- and client-component safe (no hooks). Size it by height, e.g. "h-10".
 */
export function Logo({
  className = "h-10",
  mark = false,
  inverted = false,
}: {
  className?: string;
  /** Render only the round mark (no wordmark). */
  mark?: boolean;
  /** Dark-background variant. */
  inverted?: boolean;
  /** Kept for call-site compatibility; an inline SVG needs no loading hint. */
  priority?: boolean;
}) {
  const c = inverted ? LOGO_COLORS.inverted : LOGO_COLORS.default;
  const width = mark ? LOGO_ART.height : LOGO_ART.lockupWidth;

  return (
    <svg
      viewBox={`0 0 ${width} ${LOGO_ART.height}`}
      width={width}
      height={LOGO_ART.height}
      role="img"
      aria-label={BRAND.title}
      className={`w-auto ${className}`}
    >
      <circle cx={LOGO_ART.ball.cx} cy={LOGO_ART.ball.cy} r={LOGO_ART.ball.r} fill={c.ball} />
      <path
        d={LOGO_ART.winding}
        fill="none"
        stroke={c.winding}
        strokeOpacity={c.windingOpacity}
        strokeWidth={LOGO_ART.windingWidth}
        strokeLinecap="round"
      />
      <path
        d={LOGO_ART.thread}
        fill="none"
        stroke={c.thread}
        strokeWidth={LOGO_ART.threadWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {mark ? null : (
        <>
          <path d={LOGO_ART.wordmark} fill={c.wordmark} />
          <path d={LOGO_ART.tagline} fill={c.tagline} />
        </>
      )}
    </svg>
  );
}
