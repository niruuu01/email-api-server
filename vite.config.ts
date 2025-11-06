import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  base: './',
  server: {
    host: "::",
    port: 8080,
  },
  optimizeDeps: {
    include: [
      'react-is',
      'prop-types',
      'use-sync-external-store',
      'use-sync-external-store/shim',
    ],
  },
  plugins: [
    react(),
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      // Force any accidental UMD import to use the standard entry
      'prop-types/prop-types': 'prop-types',
      'prop-types/prop-types.js': 'prop-types',
    },
    mainFields: ['module', 'main'],
  },
  // Use Vite defaults for CommonJS to avoid externalization edge-cases
  envDir: './', // Look for .env files in the root directory
  envPrefix: 'VITE_', // Only expose environment variables prefixed with VITE_
}));
