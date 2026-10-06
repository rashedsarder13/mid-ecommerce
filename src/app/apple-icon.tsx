import { ImageResponse } from "next/og";
import { LOGO_ART, LOGO_COLORS } from "@/lib/logo-art";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

const MARK = 124;

export default function AppleIcon() {
  const c = LOGO_COLORS.default;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#f7f4ee",
        }}
      >
        <svg width={MARK} height={MARK} viewBox="0 0 64 64">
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
        </svg>
      </div>
    ),
    { ...size },
  );
}
