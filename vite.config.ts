import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// 開発用のサーバーは、ログインとAPIを、起動済みの画面のサーバーへ渡す。
const server = process.env.PORTAL_URL ?? "http://127.0.0.1:13001";

export default defineConfig({
  plugins: [react()],
  build: {
    assetsInlineLimit: 0, // 埋め込みは CSP で読めない
    chunkSizeWarningLimit: 700,
  },
  server: { host: "127.0.0.1", proxy: { "/api": server, "/me": server, "/login": server, "/logout": server } },
});
