import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "いるモン",
    short_name: "いるモン",
    description: "身のまわりに隠れている「顔」を見つけて、キャラにしよう",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#275a58",
    icons: [
      { src: "/icon.png", sizes: "any", type: "image/png" },
      { src: "/apple-icon.png", sizes: "180x180", type: "image/png" },
    ],
  };
}
