import { ImageResponse } from "next/og";
import QRCode from "qrcode";
import { FRAUNCES_400_ITALIC, FRAUNCES_600, INTER_400, INTER_600 } from "./fonts.generated";
import type { Category } from "../domain/types";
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

/** Same colors as the site's category chips (`--cat-*` in globals.css). */
const CATEGORY_COLORS: Record<Category, string> = {
  open_source_projects: "#35614e",
  open_source_collaborations: "#2c5966",
  shared_apps: "#6a3f68",
  articles_resources: "#a9441c",
  talks_workshops: "#7f540f",
  community_events: "#3b4985",
};
const MONTH_LETTERS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];

/** The year at a glance: twelve columns, one dot per contribution, coloured by category. No totals. */
function YearStrip({ layout }: { layout: CardLayout }) {
  const wide = layout.format === "landscape";
  const dot = wide ? 14 : 30;
  return (
    <div style={{ display: "flex", flexDirection: "column", marginTop: wide ? 12 : 36 }}>
      <div style={{ display: "flex", alignItems: "flex-end", gap: wide ? 10 : 12 }}>
        {layout.months.map((month, i) => (
          <div key={i} style={{ display: "flex", flexDirection: "column", alignItems: "center", flex: 1 }}>
            <div style={{ display: "flex", flexDirection: "column-reverse", alignItems: "center", gap: wide ? 3 : 6 }}>
              {month.dots.map((category, j) => (
                <div
                  key={j}
                  style={{ display: "flex", width: dot, height: dot, borderRadius: dot / 2, backgroundColor: CATEGORY_COLORS[category] }}
                />
              ))}
              {month.more > 0 ? <div style={{ display: "flex", fontSize: 14, color: PALETTE.muted }}>+{month.more}</div> : null}
            </div>
            <div
              style={{
                display: "flex",
                marginTop: 8,
                paddingTop: 6,
                width: "100%",
                justifyContent: "center",
                borderTop: `2px solid ${PALETTE.line}`,
                fontSize: wide ? 16 : 24,
                color: PALETTE.muted,
              }}
            >
              {MONTH_LETTERS[i]}
            </div>
          </div>
        ))}
      </div>
      {layout.kept.length > 0 ? (
        <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 10, fontSize: wide ? 16 : 20, color: PALETTE.muted }}>
          <div style={{ display: "flex", marginRight: 6 }}>Started earlier, kept going:</div>
          {layout.kept.map((category, i) => (
            <div
              key={i}
              style={{ display: "flex", width: dot, height: dot, borderRadius: dot / 2, backgroundColor: CATEGORY_COLORS[category] }}
            />
          ))}
        </div>
      ) : null}
      {layout.legend.length > 0 ? (
        <div
          style={{ display: "flex", flexWrap: "wrap", gap: wide ? 16 : 22, marginTop: 12, fontSize: wide ? 16 : 20, color: PALETTE.muted }}
        >
          {layout.legend.map((entry) => (
            <div key={entry.category} style={{ display: "flex", alignItems: "center" }}>
              <div
                style={{
                  display: "flex",
                  width: 12,
                  height: 12,
                  borderRadius: 6,
                  marginRight: 8,
                  backgroundColor: CATEGORY_COLORS[entry.category],
                }}
              />
              {entry.label}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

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
  const pad = wide ? 44 : 72;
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

      {/* Landscape puts the headline beside the year so a busy year strip can't push them together. */}
      <div
        style={{
          display: "flex",
          flexDirection: wide ? "row" : "column",
          alignItems: wide ? "flex-end" : "flex-start",
          flexShrink: 0,
          marginTop: wide ? 8 : 36,
        }}
      >
        <div
          style={{
            display: "flex",
            flexShrink: 0,
            fontFamily: "Fraunces",
            fontWeight: 600,
            fontSize: wide ? 96 : 220,
            lineHeight: 1,
            color: PALETTE.accent,
          }}
        >
          {String(layout.year)}
        </div>
        <div
          style={{
            display: "flex",
            flexShrink: 0,
            maxWidth: wide ? 700 : 936,
            marginTop: wide ? 0 : 20,
            marginLeft: wide ? 28 : 0,
            marginBottom: wide ? 10 : 0,
            fontFamily: "Fraunces",
            fontStyle: "italic",
            fontWeight: 400,
            fontSize: wide ? 34 : 56,
            lineHeight: 1.15,
          }}
        >
          {layout.headline}
        </div>
      </div>

      <div style={{ display: "flex", flex: 1 }} />

      {layout.months.some((m) => m.dots.length) || layout.kept.length ? <YearStrip layout={layout} /> : null}

      {/* Tall formats centre the strip between the headline and the numbers instead of leaving a gap above it. */}
      {/* Satori crashes on style keys set to undefined, so each format gets its own complete style. */}
      <div style={wide ? { display: "flex", height: 10 } : { display: "flex", flex: 1 }} />

      {layout.counts.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: wide ? 10 : 14, marginBottom: wide ? 12 : 20 }}>
          {layout.counts.map((count) => (
            <div
              key={count.label}
              style={{
                display: "flex",
                alignItems: "baseline",
                padding: wide ? "6px 14px" : "10px 18px",
                borderRadius: 14,
                backgroundColor: PALETTE.card,
                borderLeft: `6px solid ${CATEGORY_COLORS[count.category]}`,
              }}
            >
              <div
                style={{
                  display: "flex",
                  fontFamily: "Fraunces",
                  fontWeight: 600,
                  fontSize: wide ? 30 : 44,
                  color: CATEGORY_COLORS[count.category],
                }}
              >
                {String(count.value)}
              </div>
              <div style={{ display: "flex", marginLeft: 8, fontSize: wide ? 17 : 22, color: PALETTE.ink }}>
                {count.label.toLowerCase()}
              </div>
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
        <div style={{ display: "flex", color: PALETTE.muted }}>{qr ? "Scan to see what I shared, with links to every original" : ""}</div>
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
