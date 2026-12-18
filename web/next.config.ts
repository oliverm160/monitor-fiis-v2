import type { NextConfig } from "next";

// Site estático (GitHub Pages). Todo o conteúdo é montado no navegador a partir do Supabase.
// No GitHub Pages o site fica em /<repositório>: o workflow define NEXT_PUBLIC_BASE_PATH.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || undefined;

const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  basePath,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
