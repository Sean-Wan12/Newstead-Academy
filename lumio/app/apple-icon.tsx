import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

const MARK = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path d="M9.5 7v10a7 7 0 0 0 7 7h3" fill="none" stroke="#187269" stroke-width="4" stroke-linecap="round"/><circle cx="23.5" cy="24" r="4" fill="#fcc000"/></svg>`;

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", background: "#fff" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`data:image/svg+xml;utf8,${encodeURIComponent(MARK)}`} width={180} height={180} alt="" />
      </div>
    ),
    size
  );
}
