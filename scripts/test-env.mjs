/**
 * scripts/test-env.mjs
 * Preloaded via `node --import ./scripts/test-env.mjs --test` before any src/ module.
 *
 * `src/config/index.js` validates required environment variables at import
 * time, so the test run needs non-empty placeholders. These are obviously fake
 * values; no network call is ever made with them (no test reaches Supabase or
 * the Discord gateway).
 */

const TEST_ENV = {
  NODE_ENV: "test",
  TZ: "Asia/Kolkata",
  LOG_LEVEL: "error",
  DISCORD_TOKEN: "test-discord-token",
  DISCORD_CLIENT_ID: "000000000000000000",
  DISCORD_GUILD_ID: "000000000000000000",
  DISCORD_QUIZ_CHANNEL_ID: "000000000000000001",
  TEST_CHANNEL_ID: "000000000000000002",
  SUPABASE_URL: "https://test-project.supabase.co",
  SUPABASE_ANON_KEY: "test-anon-key",
  SUPABASE_SERVICE_ROLE_KEY: "test-service-role-key",
  GIT_PROGRAMME_START_DATE: "2026-11-30",
};

for (const [key, value] of Object.entries(TEST_ENV)) {
  if (!process.env[key]) process.env[key] = value;
}
