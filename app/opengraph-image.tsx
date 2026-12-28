import { ImageResponse } from "next/og";

export const alt = "Corpscope — See the PPA before you resume.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: "76px 88px",
        backgroundColor: "#FAF8F3",
        color: "#14181B",
        fontFamily: "Arial, sans-serif",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
        <div style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: "#F2B01E" }} />
        <div style={{ fontSize: 28, fontWeight: 700, letterSpacing: 2, color: "#0B5D3B" }}>NYSC PPA EXPERIENCES</div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
        <div style={{ fontSize: 88, fontWeight: 700, letterSpacing: -4 }}>Corpscope</div>
        <div style={{ fontSize: 38, lineHeight: 1.25, color: "#4A5258" }}>See the PPA before you resume.</div>
      </div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", borderTop: "2px solid #E3DFD6", paddingTop: 22, fontSize: 22, color: "#4A5258" }}>
        <span>Honest reviews. Public questions. Corps member voices.</span>
        <span style={{ color: "#0B5D3B", fontWeight: 700 }}>corpscope.ng</span>
      </div>
    </div>,
    size,
  );
}
