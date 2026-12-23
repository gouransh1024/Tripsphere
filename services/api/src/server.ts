import { createApp } from './app';
import { config } from './config';
import { sweepExpiredHolds } from './services/reservationEngine';
import { logJson } from './utils/core';

const app = createApp();
const server = app.listen(config.port, () => {
  logJson('info', 'server.started', {
    port: config.port,
    env: config.env,
    dataStoreMode: config.dataStoreMode,
    pythonEngineUrl: config.pythonEngineUrl,
  });
});

// Background Hold Expiry Worker (retry-safe & idempotent)
const sweepTimer = setInterval(async () => {
  try {
    const expired = await sweepExpiredHolds();
    if (expired > 0) {
      logJson('info', 'worker.holds_expired', { expiredCount: expired });
    }
  } catch (err) {
    logJson('error', 'worker.sweep_failed', {
      error: err instanceof Error ? err.message : String(err),
    });
  }
}, config.holdSweepIntervalSeconds * 1000);

function shutdown(signal: string) {
  logJson('info', 'server.shutting_down', { signal });
  clearInterval(sweepTimer);
  server.close(() => {
    logJson('info', 'server.stopped', { signal });
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
