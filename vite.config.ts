import { defineConfig, type PluginOption } from "vite";
import react from "@vitejs/plugin-react";
// @ts-expect-error local ESM server plugin outside src
import { meprivAdminApiPlugin } from "./lib/vite-admin-plugin.mjs";

export default defineConfig({
  plugins: [react(), meprivAdminApiPlugin() as PluginOption],
});
