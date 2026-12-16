export interface NormalizedPagination {
  page: number;
  limit: number;
  from: number;
  to: number;
}

/**
 * Normalizes untrusted pagination inputs into safe, bounded offsets.
 * Prevents negative `.range()` values, NaN propagation, and unbounded page sizes.
 */
export function normalizePagination(
  page?: number | string,
  limit?: number | string,
  defaultLimit = 20,
  maxLimit = 50
): NormalizedPagination {
  const parsedPage = Number(page);
  const safePage = Number.isFinite(parsedPage) && parsedPage >= 1 ? Math.floor(parsedPage) : 1;

  const parsedLimit = Number(limit);
  const safeLimit =
    Number.isFinite(parsedLimit) && parsedLimit >= 1
      ? Math.min(maxLimit, Math.floor(parsedLimit))
      : Math.min(maxLimit, Math.max(1, defaultLimit));

  const from = (safePage - 1) * safeLimit;
  const to = from + safeLimit - 1;

  return {
    page: safePage,
    limit: safeLimit,
    from,
    to,
  };
}
