import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return { name: "Sitta Ludo", short_name: "Sitta", start_url: "/play", display: "standalone", orientation: "portrait", background_color: "#FFC42E", theme_color: "#FFC42E",
    icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }, { src: "/icon-512.png", sizes: "512x512", type: "image/png" }, { src: "/icon-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" }] };
}
