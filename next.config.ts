import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  // Pin the workspace root explicitly — without this, Turbopack infers it
  // from the nearest lockfile, which can walk up past this repo (e.g. to a
  // stray package-lock.json in a parent directory) and misconfigure the
  // build on machines/CI where one happens to exist outside this project.
  turbopack: {
    root: path.join(__dirname),
  },
  images: {
    remotePatterns: [
      // YouTube Music / YouTube thumbnails
      { protocol: 'https', hostname: '**.googleusercontent.com' },
      { protocol: 'https', hostname: 'i.ytimg.com' },
      // Demo track thumbnails on the Home tab
      { protocol: 'https', hostname: 'images.unsplash.com' },
    ],
  },
};

export default nextConfig;
