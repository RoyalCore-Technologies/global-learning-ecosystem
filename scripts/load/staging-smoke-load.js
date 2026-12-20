import http from 'k6/http';
import { check, sleep } from 'k6';

/**
 * Learnova Bounded Staging Load Test (k6)
 *
 * Safety invariants:
 * - Requires explicit STAGING_WEB_URL and STAGING_API_URL (never defaults to production).
 * - Rejects production hostnames (e.g. learnova.edu, prod.*) to prevent accidental production load.
 * - Read-only unauthenticated GET probes only (/health/ready, /courses, /explore).
 * - Conservative default VUs and duration.
 */

const WEB_URL = (__ENV.STAGING_WEB_URL || '').trim().replace(/\/+$/, '');
const API_URL = (__ENV.STAGING_API_URL || '').trim().replace(/\/+$/, '');

function assertSafeStagingTarget(url, label) {
  if (!url) {
    throw new Error(`CONFIGURATION ERROR: ${label} must be explicitly provided.`);
  }
  if (!/^https?:\/\//i.test(url)) {
    throw new Error(`CONFIGURATION ERROR: ${label} must be an http(s) URL.`);
  }
  const lower = url.toLowerCase();
  const forbiddenPatterns = [
    'learnova.edu',
    '//prod.',
    '.prod.',
    '-prod.',
    'production',
  ];
  for (const pat of forbiddenPatterns) {
    if (lower.includes(pat) && !lower.includes('staging')) {
      throw new Error(`SAFETY ABORT: ${label} (${url}) appears to target production.`);
    }
  }
}

assertSafeStagingTarget(WEB_URL, 'STAGING_WEB_URL');
assertSafeStagingTarget(API_URL, 'STAGING_API_URL');

const VUS = Number(__ENV.K6_VUS || 5);
const DURATION = __ENV.K6_DURATION || '30s';
const P95_MS = Number(__ENV.K6_P95_THRESHOLD_MS || 500);

export const options = {
  vus: VUS,
  duration: DURATION,
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: [`p(95)<${P95_MS}`],
  },
};

export default function () {
  const readyRes = http.get(`${API_URL}/health/ready`);
  check(readyRes, {
    'API /health/ready status 200': (r) => r.status === 200,
  });

  const coursesRes = http.get(`${WEB_URL}/courses`);
  check(coursesRes, {
    'Web /courses status 200': (r) => r.status === 200,
  });

  const exploreRes = http.get(`${WEB_URL}/explore`);
  check(exploreRes, {
    'Web /explore status 200': (r) => r.status === 200,
  });

  sleep(1);
}
