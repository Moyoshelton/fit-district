import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "FIT DISTRICT — Zimbabwean fashion brands and independent style";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#101010",
          color: "#ffffff",
          padding: "68px 76px",
          fontFamily: "Arial, Helvetica, sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div style={{ width: 30, height: 30, border: "3px solid #ffffff" }} />
          <div style={{ fontSize: 24, fontWeight: 900, letterSpacing: 2 }}>FIT DISTRICT</div>
          <div style={{ marginLeft: "auto", fontSize: 17, letterSpacing: 4, color: "#b8b8b8" }}>ZW / STYLE CULTURE</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ fontSize: 72, lineHeight: 0.95, fontWeight: 900, letterSpacing: -4 }}>
            DISCOVER<br />YOUR DISTRICT.
          </div>
          <div style={{ fontSize: 28, color: "#c8c8c8" }}>
            Zimbabwean fashion brands. Independent style.
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", borderTop: "1px solid #555555", paddingTop: 22, fontSize: 17, letterSpacing: 3 }}>
          <span>LOCAL LABELS / FRESH LOOKS / NEW PERSPECTIVES</span>
          <span>FITDISTRICT.SYNEXISTECH.CO.ZW</span>
        </div>
      </div>
    ),
    { ...size },
  );
}
