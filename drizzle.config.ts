import { defineConfig } from "drizzle-kit";

export default defineConfig({
  out: "./drizzle",
  schema: "./sites/schema.ts",
  dialect: "sqlite",
});
