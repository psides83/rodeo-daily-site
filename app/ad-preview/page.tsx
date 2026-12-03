import { notFound } from "next/navigation";
import { AmazonAdsPreview } from "../components/google-ads";

export default function AdPreviewPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return (
    <main style={{ maxWidth: 900, margin: "0 auto", padding: "32px 20px" }}>
      <h1 style={{ fontSize: "1.75rem", marginBottom: 8 }}>Amazon category ads</h1>
      <p style={{ marginBottom: 24 }}>Rodeo Daily · All 9 designs · Tracking ID: twmedia-20</p>
      <div style={{ display: "grid", gap: 16 }}><AmazonAdsPreview /></div>
    </main>
  );
}
