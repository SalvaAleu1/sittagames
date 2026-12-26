import type { Metadata, Viewport } from "next";
import "@fontsource-variable/rubik";
import "./globals.css";
import { Shell } from "@/components/Shell";
const site = process.env.NEXT_PUBLIC_SITE_URL || "https://sittagames.vercel.app";
export const metadata: Metadata = {
  metadataBase: new URL(site), title: { default: "Sitta", template: "%s | Sitta" },
  description: "Ludo, football and dominoes against real people.",
  openGraph: { title: "Sitta", description: "Ludo, football and dominoes against real people.", images: ["/share.png"], type: "website" },
  twitter: { card: "summary_large_image" }, appleWebApp: { capable: true, title: "Sitta", statusBarStyle: "default" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#FFC42E" };
export default function Layout({ children }: { children: React.ReactNode }) { return <html lang="en"><body><Shell>{children}</Shell></body></html>; }
