import { describe, it, expect, vi } from 'vitest';
import { validateWorkerEnvironment } from './worker.js';

describe('Worker Bootstrap Environment Validation', () => {
  it('fails closed when APP_MODE is not worker or ENABLE_WEBHOOK_WORKER is not true', () => {
    const logger = { warn: vi.fn() };
    expect(() => validateWorkerEnvironment({ APP_MODE: 'api' }, logger)).toThrow(/APP_MODE=worker/);
    expect(() =>
      validateWorkerEnvironment({ APP_MODE: 'worker', ENABLE_WEBHOOK_WORKER: 'false' }, logger)
    ).toThrow(/ENABLE_WEBHOOK_WORKER=true/);
  });

  it('warns when ENABLE_BACKGROUND_QUEUES is omitted and fails closed when BACKGROUND_QUEUES_REQUIRED=true', () => {
    const logger = { warn: vi.fn() };
    expect(() =>
      validateWorkerEnvironment(
        { APP_MODE: 'worker', ENABLE_WEBHOOK_WORKER: 'true' },
        logger
      )
    ).not.toThrow();
    expect(logger.warn).toHaveBeenCalledTimes(1);

    expect(() =>
      validateWorkerEnvironment(
        {
          APP_MODE: 'worker',
          ENABLE_WEBHOOK_WORKER: 'true',
          BACKGROUND_QUEUES_REQUIRED: 'true',
        },
        logger
      )
    ).toThrow(/BACKGROUND_QUEUES_REQUIRED=true/);
  });

  it('passes cleanly without warning when APP_MODE=worker, ENABLE_WEBHOOK_WORKER=true, and ENABLE_BACKGROUND_QUEUES=true', () => {
    const logger = { warn: vi.fn() };
    expect(() =>
      validateWorkerEnvironment(
        {
          APP_MODE: 'worker',
          ENABLE_WEBHOOK_WORKER: 'true',
          ENABLE_BACKGROUND_QUEUES: 'true',
          BACKGROUND_QUEUES_REQUIRED: 'true',
        },
        logger
      )
    ).not.toThrow();
    expect(logger.warn).not.toHaveBeenCalled();
  });
});
