import { ImageResponse } from "next/og";
import { BRAND } from "@/lib/brand";
import { LOGO_ART, LOGO_COLORS } from "@/lib/logo-art";

export const alt = BRAND.title;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const LOGO_WIDTH = 760;
const LOGO_HEIGHT = Math.round((LOGO_WIDTH * LOGO_ART.height) / LOGO_ART.lockupWidth);

export default function OpengraphImage() {
  const c = LOGO_COLORS.default;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          position: "relative",
          overflow: "hidden",
          padding: "0 96px",
          background: "#f7f4ee",
          color: "#1b1e33",
        }}
      >
        {/* Soft indigo / marigold accents */}
        <div
          style={{
            position: "absolute",
            right: -150,
            top: -170,
            width: 520,
            height: 520,
            borderRadius: 260,
            background: "#e4e7f6",
          }}
        />
        <div
          style={{
            position: "absolute",
            right: 120,
            bottom: -90,
            width: 220,
            height: 220,
            borderRadius: 110,
            background: "#f7e4bb",
          }}
        />
        <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 16, display: "flex" }}>
          <div style={{ flex: 1, background: "#2f3c8f" }} />
          <div style={{ width: 240, background: "#e3a53c" }} />
        </div>

        <svg width={LOGO_WIDTH} height={LOGO_HEIGHT} viewBox={`0 0 ${LOGO_ART.lockupWidth} ${LOGO_ART.height}`}>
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
          <path d={LOGO_ART.wordmark} fill={c.wordmark} />
          <path d={LOGO_ART.tagline} fill={c.tagline} />
        </svg>

        <div
          style={{
            display: "flex",
            marginTop: 52,
            maxWidth: 900,
            textWrap: "balance",
            fontSize: 32,
            lineHeight: 1.4,
            color: "#3a3f66",
          }}
        >
          {BRAND.description}
        </div>
        <div style={{ display: "flex", marginTop: 20, fontSize: 28, color: "#2f3c8f" }}>
          {BRAND.slogan}
        </div>
      </div>
    ),
    { ...size },
  );
}
