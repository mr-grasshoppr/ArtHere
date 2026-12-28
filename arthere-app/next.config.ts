import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Hide the Next.js "N" badge in dev previews (dev-only; no effect in production).
  devIndicators: false,
  // Headless Chromium for profile screenshots must stay un-bundled.
  serverExternalPackages: ["puppeteer-core", "@sparticuz/chromium"],
  // Friendly short links for outbound email/social — nicer than pasting the
  // full /contact?type=featured URL into a message. Add more here as other
  // intents need one.
  async redirects() {
    return [
      { source: "/featured", destination: "/contact?type=featured", permanent: false },
      { source: "/getfeatured", destination: "/contact?type=featured", permanent: false },
      { source: "/get-featured", destination: "/contact?type=featured", permanent: false },
      { source: "/partner", destination: "/contact?type=partner", permanent: false },
      { source: "/bringus", destination: "/contact?type=bring", permanent: false },
      // Tualatin traffic signal box wraps call for artists (deadline
      // 2026-12-02). Temporary (307) so it can be repointed or removed
      // once the call closes.
      { source: "/artbox", destination: "https://parks.tualatinoregon.gov/arts-culture/traffic-signal-box-wraps-call-to-artists/", permanent: false },
      // /calls is the evergreen Instagram bio link: repoint it at whichever
      // call for artists is currently being promoted. If more than one call
      // is ever open at once, replace this with a real page listing them.
      { source: "/calls", destination: "https://parks.tualatinoregon.gov/arts-culture/traffic-signal-box-wraps-call-to-artists/", permanent: false },
      // The "network" tab became one view of the "map" tab — keep old
      // bookmarks and shared links landing on the same graph.
      { source: "/cities/:slug/network", destination: "/cities/:slug/map?view=network", permanent: true },
      // The 2026 newsletter's first address. Test copies already emailed point
      // at the old page and pictures.
      { source: "/newsletter/year-in-review", destination: "/newsletter/2026-in-review", permanent: true },
      { source: "/newsletters/year-in-review/:file", destination: "/newsletters/2026-in-review/:file", permanent: true },
    ];
  },
  images: {
    // Next 16 rejects any quality not listed here (400). 75 is the default
    // used for content images; 50 is for the city page's ambient artwork
    // background, which is decorative, in motion, and partly masked — it
    // does not need content-grade fidelity, and there are ~150 tiles of it.
    qualities: [50, 75],
    remotePatterns: [
      // Vercel Blob storage
      { protocol: "https", hostname: "*.public.blob.vercel-storage.com" },
      // Squarespace CDN (for migrated/prototype artist images)
      { protocol: "https", hostname: "images.squarespace-cdn.com" },
      // Instagram CDN (read-only profile images)
      { protocol: "https", hostname: "*.cdninstagram.com" },
      // Adobe Portfolio CDN
      { protocol: "https", hostname: "cdn.myportfolio.com" },
      // Wix CDN
      { protocol: "https", hostname: "static.wixstatic.com" },
    ],
  },
};

export default nextConfig;
