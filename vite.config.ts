import basicSsl from "@vitejs/plugin-basic-ssl";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Kontent.ai loads custom apps over HTTPS only, so the dev server uses a self-signed certificate.
// "pnpm preview" is for viewing the build on this computer and stays on plain HTTP.
export default defineConfig(({ isPreview }) => ({
  plugins: isPreview ? [react()] : [react(), basicSsl()],
}));
