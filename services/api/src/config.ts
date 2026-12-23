import dotenv from 'dotenv';

dotenv.config();

export const config = {
  env: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.API_PORT ?? 4000),
  corsOrigins: (process.env.CORS_ORIGINS ?? 'http://localhost:3000').split(',').map((s) => s.trim()),
  dataStoreMode: process.env.DATA_STORE_MODE ?? 'memory',
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET ?? 'tripsphere-dev-access-secret-change-in-prod-32b',
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET ?? 'tripsphere-dev-refresh-secret-change-in-prod-32b',
  jwtAccessTtlSeconds: Number(process.env.JWT_ACCESS_TTL_SECONDS ?? 900),
  jwtRefreshTtlSeconds: Number(process.env.JWT_REFRESH_TTL_SECONDS ?? 604800),
  pythonEngineUrl: process.env.PYTHON_ENGINE_URL ?? 'http://localhost:8000',
  pythonEngineTimeoutMs: Number(process.env.PYTHON_ENGINE_TIMEOUT_MS ?? 3000),
  paymentWebhookSecret: process.env.PAYMENT_WEBHOOK_SECRET ?? 'tripsphere-sandbox-webhook-secret',
  holdTtlMinutes: Number(process.env.HOLD_TTL_MINUTES ?? 15),
  holdSweepIntervalSeconds: Number(process.env.HOLD_SWEEP_INTERVAL_SECONDS ?? 30),
  maxJobRetries: Number(process.env.MAX_JOB_RETRIES ?? 3),
};
