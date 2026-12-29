import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
export default defineConfig({
  root: "web", cacheDir: `../node_modules/.vite-${process.env.WEB_PORT ?? 4181}`, plugins: [react()], build: { outDir: process.env.OUT_DIR || "../dist", emptyOutDir: true, assetsInlineLimit: 0 },
  server: { port: Number(process.env.WEB_PORT ?? 4181), proxy: { "/api": { target: `http://127.0.0.1:${process.env.PORT ?? 4180}`, changeOrigin: false } }, fs: { allow: [".."] } },
});
