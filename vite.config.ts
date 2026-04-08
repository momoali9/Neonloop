// vite.config.ts
import { defineConfig } from "vite";

export default defineConfig({
  // Make asset paths relative so the game runs on CrazyGames and local servers
  base: "./",
  build: {
    outDir: "dist",
    emptyOutDir: true, // clears dist before each build
  },
});
