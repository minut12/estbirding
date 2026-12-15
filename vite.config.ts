import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { brandYearPlugin } from "./vite/brandYearPlugin";

// https://vitejs.dev/config/
export default defineConfig(() => ({
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
  },
  define: {
    '__BUILD_TIME__': JSON.stringify(new Date().toISOString()),
  },
  plugins: [react(), brandYearPlugin()], // P203: yearly brand set
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));
