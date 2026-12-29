import { defineConfig } from "vitest/config";

// The routes import with "@/", as tsconfig.json says.
export default defineConfig({ resolve: { tsconfigPaths: true } });
