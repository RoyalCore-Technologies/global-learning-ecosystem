import { describe, it, expect } from 'vitest';
import { normalizePagination } from './pagination.util.js';

describe('normalizePagination', () => {
  it('applies defaults when values are omitted or NaN', () => {
    expect(normalizePagination(undefined, undefined)).toEqual({
      page: 1,
      limit: 20,
      from: 0,
      to: 19,
    });
    expect(normalizePagination('abc', 'NaN')).toEqual({
      page: 1,
      limit: 20,
      from: 0,
      to: 19,
    });
  });

  it('clamps negative or zero values to safe lower bounds', () => {
    expect(normalizePagination(-3, 0)).toEqual({
      page: 1,
      limit: 20,
      from: 0,
      to: 19,
    });
    expect(normalizePagination(0, -10)).toEqual({
      page: 1,
      limit: 20,
      from: 0,
      to: 19,
    });
  });

  it('caps limit at maxLimit and computes stable offsets', () => {
    expect(normalizePagination(3, 500, 20, 50)).toEqual({
      page: 3,
      limit: 50,
      from: 100,
      to: 149,
    });
  });
});
