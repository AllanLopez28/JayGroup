import { defineConfig } from "drizzle-kit";

// Migrations and seed use the Supabase session pooler (DATABASE_URL_DIRECT, port 5432).
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/lib/db/schema/index.ts",
  out: "./drizzle",
  schemaFilter: ["app"],
  dbCredentials: {
    url: process.env.DATABASE_URL_DIRECT ?? "",
  },
  strict: true,
  verbose: false,
});
