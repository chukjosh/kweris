import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Produces a minimal .next/standalone server (its own copy of only the
  // node_modules it actually needs) instead of requiring the full
  // node_modules tree in the final container image. See Dockerfile.
  output: "standalone",
  turbopack: {},
  webpack: (config, { isServer, webpack }) => {
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        https: false,
      };
      // pptxgenjs imports node:fs and node:https in its ES module; strip the
      // node: prefix so webpack's resolve.fallback can stub them out on client.
      config.plugins.push(
        new webpack.NormalModuleReplacementPlugin(/^node:/, (resource: { request: string }) => {
          resource.request = resource.request.replace(/^node:/, "");
        })
      );
    }
    return config;
  },
};

export default nextConfig;
