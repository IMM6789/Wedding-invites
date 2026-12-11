import type { NextConfig } from 'next';

const config: NextConfig = {
  // PGlite ships a WASM build of Postgres; keep it out of the bundler.
  serverExternalPackages: ['@electric-sql/pglite', 'postgres'],
  poweredByHeader: false,
  // The app applies supabase/migrations on first database access, so ship them with the server.
  outputFileTracingIncludes: { '/**': ['./supabase/migrations/*.sql'] },
};

export default config;
