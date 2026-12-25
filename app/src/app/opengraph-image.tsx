import { ImageResponse } from "next/og";
import en from "@/messages/en.json";

export const alt = `${en.appName}: ${en.appLine}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const steps = [
  en.homeStep1Title,
  en.homeStep2Title,
  en.homeStep3Title,
  en.homeStep4Title,
  en.homeStep5Title,
];

// The picture that X, WhatsApp and others show next to a shared link.
export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 80,
          background: "#f5b301",
          color: "#1f1a10",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          <div style={{ fontSize: 128, fontWeight: 700, letterSpacing: -4 }}>
            {en.appName}
          </div>
          <div style={{ fontSize: 48, lineHeight: 1.3 }}>{en.appLine}</div>
        </div>
        <div style={{ display: "flex", gap: 20 }}>
          {steps.map((step) => (
            <div
              key={step}
              style={{
                background: "#fdf6e3",
                borderRadius: 20,
                padding: "18px 34px",
                fontSize: 40,
              }}
            >
              {step}
            </div>
          ))}
        </div>
      </div>
    ),
    size,
  );
}
