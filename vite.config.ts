import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsconfigPaths from "vite-tsconfig-paths";

const API = process.env.API_URL ?? "http://localhost:3001";

export default defineConfig({
  plugins: [react(), tailwindcss(), tsconfigPaths()],
  server: {
    host: "0.0.0.0",
    port: 5173,
    // /api -> Express + SQLite (şol bir origin ýaly işleýär, cookie ýönekeý)
    proxy: { "/api": { target: API, changeOrigin: false } },
  },
});
