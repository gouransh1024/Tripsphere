export class AsyncMutex {
  private chain: Promise<void> = Promise.resolve();

  async runExclusive<T>(fn: () => Promise<T> | T): Promise<T> {
    let release!: () => void;
    const next = new Promise<void>((resolve) => {
      release = resolve;
    });
    const prev = this.chain;
    this.chain = prev.then(() => next);
    await prev;
    try {
      return await fn();
    } finally {
      release();
    }
  }
}

export class AppError extends Error {
  constructor(
    public statusCode: number,
    public code: string,
    message: string,
    public details?: unknown
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export const metrics = {
  httpRequestsTotal: 0,
  holdsCreatedTotal: 0,
  holdsExpiredTotal: 0,
  reservationsConfirmedTotal: 0,
  reservationsCancelledTotal: 0,
  paymentFailuresTotal: 0,
  duplicateWebhooksIgnoredTotal: 0,
  inventoryConflictsTotal: 0,
};

export function logJson(level: 'info' | 'warn' | 'error', message: string, meta: Record<string, unknown> = {}) {
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    service: 'tripsphere-api',
    message,
    ...meta,
  };
  if (level === 'error') {
    console.error(JSON.stringify(entry));
  } else if (level === 'warn') {
    console.warn(JSON.stringify(entry));
  } else {
    console.log(JSON.stringify(entry));
  }
}
