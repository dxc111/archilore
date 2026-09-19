import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  schema: './src/main/storage/schema/index.ts',
  out: './drizzle',
  dialect: 'sqlite',
});
