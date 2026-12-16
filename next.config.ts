import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // O login do Spotify só aceita 127.0.0.1 (não localhost) em ambiente local.
  allowedDevOrigins: ["127.0.0.1"],
};

export default nextConfig;
