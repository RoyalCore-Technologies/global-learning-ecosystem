import { describe, it, expect } from 'vitest';
import { OFFLINE_MESSAGE, ONLINE_MESSAGE } from './network-status';

describe('NetworkStatus Component Logic & Constants', () => {
  it('contains the exact specified offline message without cache promises', () => {
    expect(OFFLINE_MESSAGE).toBe(
      'You are currently offline. Please reconnect to resume streaming and save progress.'
    );
    expect(OFFLINE_MESSAGE).not.toContain('Cached materials remain accessible');
  });

  it('contains the specified online reconnection confirmation message', () => {
    expect(ONLINE_MESSAGE).toBe('Connection restored. You are back online.');
  });
});
