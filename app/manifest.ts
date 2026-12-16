export default function manifest() {
  return {
    name: "Ledgers",
    short_name: "Ledgers",
    start_url: "/",
    display: "standalone",
    background_color: "#101113",
    theme_color: "#101113",
    id: "/",
    scope: "/",
    icons: [192, 512].map((n) => ({
      src: "/icon-" + n + ".png",
      sizes: n + "x" + n,
      type: "image/png",
    })),
  };
}
