import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, ".", "");
  // Fail the Render build instead of publishing a site that calls localhost.
  if (command === "build" && env.RENDER === "true") {
    for (const key of ["VITE_INTELLIGENCE_API_URL", "VITE_TACTIXR_SIMULATOR_URL"]) {
      try {
        const url = new URL(env[key] || "");
        if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash ||
            ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
            (key === "VITE_INTELLIGENCE_API_URL" && url.pathname !== "/")) throw new Error();
      } catch {
        throw new Error(`Set ${key} to its public HTTPS service URL before building on Render. The API URL must have no /api suffix.`);
      }
    }
  }
  return { plugins: [react(), tailwindcss()] };
});
