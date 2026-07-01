import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // @resvg/resvg-js ships a native (.node) binding that the bundler can't inline —
  // keep it (and other native/heavy server libs) as a runtime require in server code.
  serverExternalPackages: ["@resvg/resvg-js"],
};

export default nextConfig;
