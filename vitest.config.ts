/// <reference types="vitest/config" />
import { getViteConfig } from "astro/config";

// getViteConfig lets tests render .astro components through astro/container.
export default getViteConfig({
  test: { environment: "node", include: ["tests/**/*.test.ts"] },
});
