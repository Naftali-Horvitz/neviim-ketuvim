import { describe, expect, it } from 'vitest';
import { ApiError } from './client.ts';
import { shouldRetry } from './queryClient.ts';

describe('shouldRetry', () => {
  it('tries again, at most twice, when the API cannot be reached or fails on its side', () => {
    const offline = new ApiError('Cannot reach the API', 'NETWORK_ERROR');
    const failed = new ApiError('failed', 'HTTP_ERROR', 503);
    expect(shouldRetry(0, offline)).toBe(true);
    expect(shouldRetry(1, failed)).toBe(true);
    expect(shouldRetry(2, offline)).toBe(false);
  });

  it('does not try again for answers that will not change', () => {
    for (const status of [400, 401, 403, 404, 409]) {
      expect(shouldRetry(0, new ApiError('no', 'HTTP_ERROR', status))).toBe(false);
    }
    expect(shouldRetry(0, new Error('bug'))).toBe(false);
  });
});
