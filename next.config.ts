import path from "path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    root: path.join(__dirname),
  },
  poweredByHeader: false,
  images: {
    contentDispositionType: "inline",
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 60 * 60 * 24 * 30,
  },
  // Baseline security headers. A full Content-Security-Policy is left for later: the inline theme
  // script and Cloudflare's injected scripts need hashes first.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
        ],
      },
      {
        // try-it demos for prospects (/try/reminders?b=...): personalised by link, keep them out of search results
        source: "/try/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
      {
        // unlisted proposal for Safland: keep it out of search results
        source: "/safland/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
      {
        source: "/safland",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
      {
        // the other unlisted client pages carry noindex in the page only; this also covers their pictures and video
        source: "/:page(kaia|kaia.html|carsen|trophy)",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
      {
        source: "/:dir(carsen|trophy)/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
    ];
  },
  // Unlisted client concept pages (noindex in the page itself, not linked from the site)
  async rewrites() {
    return [
      { source: "/kaia", destination: "/kaia.html" },
      { source: "/carsen", destination: "/carsen/index.html" },
      { source: "/trophy", destination: "/trophy/index.html" },
      { source: "/safland", destination: "/safland/index.html" },
    ];
  },
  async redirects() {
    return [
      // One canonical host (below): send www to the bare domain so search engines
      // don't treat the two as duplicate copies of the site.
      // the spreadsheet tool grew into Sketch my app (a spreadsheet's top row still works there)
      { source: "/spreadsheet", destination: "/sketch", permanent: true },
      {
        source: "/:path*",
        has: [{ type: "host", value: "www.flowrate.agency" }],
        destination: "https://flowrate.agency/:path*",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
