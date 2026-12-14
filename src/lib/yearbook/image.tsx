import { ImageResponse } from "next/og";
import QRCode from "qrcode";
import { FRAUNCES_400_ITALIC, FRAUNCES_600, INTER_400, INTER_600 } from "./fonts.generated";
import type { CardLayout } from "./layout";

const PALETTE = {
  paper: "#FBF6EC",
  ink: "#1E2A2F",
  muted: "#5B6670",
  accent: "#B3471F",
  sage: "#3D6B57",
  line: "#E6DCC8",
  card: "#FFFFFF",
} as const;

function font(base64: string): ArrayBuffer {
  const bytes = Buffer.from(base64, "base64");
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

const FONTS = [
  { name: "Inter", data: font(INTER_400), weight: 400 as const, style: "normal" as const },
  { name: "Inter", data: font(INTER_600), weight: 600 as const, style: "normal" as const },
  { name: "Fraunces", data: font(FRAUNCES_600), weight: 600 as const, style: "normal" as const },
  { name: "Fraunces", data: font(FRAUNCES_400_ITALIC), weight: 400 as const, style: "italic" as const },
];

function Card({ layout, qr }: { layout: CardLayout; qr: string | null }) {
  const wide = layout.format === "landscape";
  const pad = wide ? 56 : 72;
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        backgroundColor: PALETTE.paper,
        color: PALETTE.ink,
        padding: pad,
        fontFamily: "Inter",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 24, color: PALETTE.muted }}>
        <div style={{ display: "flex" }}>{layout.displayName}</div>
        <div style={{ display: "flex", color: PALETTE.accent, fontWeight: 600 }}>My Year of Giving Back · {layout.year}</div>
      </div>

      <div
        style={{
          display: "flex",
          marginTop: wide ? 28 : 48,
          fontFamily: "Fraunces",
          fontWeight: 600,
          fontSize: wide ? 50 : 64,
          lineHeight: 1.1,
        }}
      >
        {layout.headline}
      </div>

      {layout.favorite && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            marginTop: wide ? 24 : 40,
            padding: wide ? "18px 24px" : "28px 32px",
            backgroundColor: PALETTE.card,
            borderLeft: `8px solid ${PALETTE.accent}`,
            borderRadius: 12,
          }}
        >
          <div style={{ display: "flex", fontSize: 20, color: PALETTE.accent, fontWeight: 600 }}>Favorite · {layout.favorite.category}</div>
          <div
            style={{
              display: "flex",
              marginTop: 6,
              fontFamily: "Fraunces",
              fontStyle: "italic",
              fontSize: wide ? 30 : 38,
              lineHeight: 1.2,
            }}
          >
            {layout.favorite.title}
          </div>
        </div>
      )}

      <div style={{ display: "flex", flexDirection: "column", marginTop: wide ? 18 : 32, gap: wide ? 8 : 14 }}>
        {layout.items.map((item) => (
          <div key={item.title} style={{ display: "flex", alignItems: "flex-start", fontSize: wide ? 24 : 30, lineHeight: 1.25 }}>
            <div
              style={{
                display: "flex",
                width: 12,
                height: 12,
                borderRadius: 6,
                backgroundColor: PALETTE.sage,
                marginRight: 14,
                marginTop: wide ? 6 : 10,
              }}
            />
            <div style={{ display: "flex", flex: 1 }}>{item.title}</div>
          </div>
        ))}
      </div>

      <div style={{ display: "flex", flex: 1 }} />

      {layout.counts.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginBottom: 20 }}>
          {layout.counts.map((count) => (
            <div
              key={count.label}
              style={{
                display: "flex",
                fontSize: 20,
                padding: "8px 16px",
                borderRadius: 999,
                border: `2px solid ${PALETTE.line}`,
                color: PALETTE.ink,
              }}
            >
              {count.value} {count.label.toLowerCase()}
            </div>
          ))}
        </div>
      )}

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          borderTop: `2px solid ${PALETTE.line}`,
          paddingTop: 18,
          fontSize: 22,
        }}
      >
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", color: PALETTE.ink, fontWeight: 600 }}>{layout.footerUrl}</div>
          <div style={{ display: "flex", color: PALETTE.muted, fontSize: 18, marginTop: 4 }}>Every item links to the original</div>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element -- Satori renders plain <img> */}
        {qr ? <img src={qr} width={wide ? 84 : 120} height={wide ? 84 : 120} alt="" /> : null}
      </div>
    </div>
  );
}

async function qrFor(url: string): Promise<string> {
  const svg = await QRCode.toString(url, {
    type: "svg",
    margin: 0,
    errorCorrectionLevel: "M",
    color: { dark: PALETTE.ink, light: PALETTE.paper },
  });
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

/** Renders a CardLayout to PNG. Fonts are embedded and the layout is precomputed, so output is deterministic. */
export async function renderCard(layout: CardLayout, headers: Record<string, string> = {}, profileUrl?: string): Promise<ImageResponse> {
  const qr = profileUrl && /^https?:\/\//.test(profileUrl) ? await qrFor(profileUrl) : null;
  return new ImageResponse(<Card layout={layout} qr={qr} />, {
    width: layout.width,
    height: layout.height,
    fonts: FONTS,
    headers,
  });
}
