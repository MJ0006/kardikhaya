import type { MetadataRoute } from "next";
import en from "@/messages/en.json";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: en.appName,
    short_name: en.appName,
    description: en.appLine,
    start_url: "/",
    display: "standalone",
    background_color: "#fdf6e3",
    theme_color: "#f5b301",
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
