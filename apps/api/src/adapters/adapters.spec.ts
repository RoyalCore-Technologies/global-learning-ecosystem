import { describe, it, expect, vi, afterEach } from 'vitest';
import { ResendEmailAdapter, LocalMockEmailAdapter, createEmailAdapter } from './email.adapter.js';
import {
  validateUploadRequest,
  R2StorageAdapter,
  LocalMockStorageAdapter,
  createStorageAdapter,
} from './storage.adapter.js';
import { SentryTelemetryAdapter, scrubTelemetryPayload, createTelemetryAdapter } from './telemetry.adapter.js';
import {
  HttpMalwareScannerAdapter,
  LocalMockMalwareScannerAdapter,
  MalwareScanService,
  createMalwareScannerProvider,
} from './malware-scanner.js';

describe('Phase I Workstream A: External Service Adapters', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Email Adapter (Resend & LocalMock)', () => {
    it('defaults to LocalMockEmailAdapter when RESEND_API_KEY is absent or sanitized', async () => {
      const adapter = createEmailAdapter({ RESEND_API_KEY: 're_sanitized_staging_resend_key' });
      expect(adapter.providerName).toBe('LOCAL_MOCK');

      const res = await adapter.sendEmail({
        to: 'parent@example.org',
        subject: 'Guardian Consent Request',
        html: '<p>Please approve consent</p>',
      });
      expect(res.status).toBe('QUEUED_LOCAL');
      expect((adapter as LocalMockEmailAdapter).outbox).toHaveLength(1);
    });

    it('sends email via Resend REST API and handles 200 OK and 429 quota exceeded', async () => {
      const fetchSpy = vi
        .spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce(new Response(JSON.stringify({ id: 're_msg_123' }), { status: 200 }))
        .mockResolvedValueOnce(new Response(JSON.stringify({ message: 'daily_quota_exceeded' }), { status: 429 }));

      const adapter = new ResendEmailAdapter('re_live_valid_key_123456', 'Learnova <no-reply@learnova.edu>');
      const ok = await adapter.sendEmail({
        to: 'guardian@family.org',
        subject: 'Verify Consent',
        html: '<p>Confirm</p>',
      });
      expect(ok.status).toBe('SENT');
      expect(ok.messageId).toBe('re_msg_123');

      const limited = await adapter.sendEmail({
        to: 'guardian@family.org',
        subject: 'Verify Consent',
        html: '<p>Confirm</p>',
      });
      expect(limited.status).toBe('RATE_LIMITED');
      expect(fetchSpy).toHaveBeenCalledTimes(2);
    });
  });

  describe('Cloudflare R2 Storage Adapter & Upload Validation', () => {
    it('rejects path traversal, oversized files, and disallowed MIME types', () => {
      const badMime = validateUploadRequest({
        bucket: 'avatars',
        filename: 'payload.exe',
        mimeType: 'application/x-msdownload',
        sizeBytes: 1024,
        ownerId: 'user-1234',
      });
      expect(badMime.valid).toBe(false);

      const tooBig = validateUploadRequest({
        bucket: 'avatars',
        filename: 'photo.png',
        mimeType: 'image/png',
        sizeBytes: 10 * 1024 * 1024, // > 5MB
        ownerId: 'user-1234',
      });
      expect(tooBig.valid).toBe(false);

      const safe = validateUploadRequest({
        bucket: 'submissions',
        filename: '../../etc/passwd\0report.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 2048,
        ownerId: 'user-1234',
      });
      expect(safe.valid).toBe(true);
      expect(safe.sanitizedFilename).not.toContain('..');
      expect(safe.sanitizedFilename).not.toContain('/');
      expect(safe.objectKey.startsWith('user-1234/')).toBe(true);
    });

    it('generates SigV4 presigned PUT URLs for Cloudflare R2 and gates downloads on CLEAN scan status', async () => {
      const r2 = new R2StorageAdapter(
        'https://123456789.r2.cloudflarestorage.com',
        'R2_ACCESS_KEY_TEST',
        'R2_SECRET_KEY_TEST',
        {
          avatars: 'learnova-staging-avatars',
          courses: 'learnova-staging-courses',
          submissions: 'learnova-staging-submissions',
        }
      );

      const presigned = await r2.createPresignedUploadUrl({
        bucket: 'courses',
        filename: 'syllabus.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 4096,
        ownerId: 'educator-99',
      });

      expect(presigned.provider).toBe('CLOUDFLARE_R2');
      expect(presigned.uploadUrl).toContain('X-Amz-Algorithm=AWS4-HMAC-SHA256');
      expect(presigned.uploadUrl).toContain('X-Amz-Expires=300');
      expect(presigned.uploadUrl).toContain('X-Amz-SignedHeaders=host');
      expect(presigned.uploadUrl).toContain('X-Amz-Signature=');
      expect(presigned.scanStatus).toBe('PENDING_SCAN');
      expect(r2.isDownloadAllowed('PENDING_SCAN')).toBe(false);
      expect(r2.isDownloadAllowed('SCAN_ERROR')).toBe(false);
      expect(r2.isDownloadAllowed('INFECTED')).toBe(false);
      expect(r2.isDownloadAllowed('CLEAN')).toBe(true);

      const fallback = createStorageAdapter({});
      expect(fallback).toBeInstanceOf(LocalMockStorageAdapter);
    });

    it('produces deterministic AWS4-HMAC-SHA256 signature matching reference SigV4 calculation', async () => {
      const crypto = await import('crypto');
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-11-27T12:00:00.000Z'));

      try {
        const r2 = new R2StorageAdapter(
          'https://123456789.r2.cloudflarestorage.com',
          'AKIAIOSFODNN7EXAMPLE',
          'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
          {
            avatars: 'avatars-bucket',
            courses: 'courses-bucket',
            submissions: 'submissions-bucket',
          }
        );
        const res = await r2.createPresignedUploadUrl(
          {
            bucket: 'avatars',
            filename: 'avatar.png',
            mimeType: 'image/png',
            sizeBytes: 512,
            ownerId: 'user-1001',
          },
          600
        );

        const url = new URL(res.uploadUrl);
        expect(url.searchParams.get('X-Amz-Date')).toBe('20261127T120000Z');
        expect(url.searchParams.get('X-Amz-Expires')).toBe('600');
        expect(url.searchParams.get('X-Amz-Credential')).toBe(
          'AKIAIOSFODNN7EXAMPLE/20261127/auto/s3/aws4_request'
        );

        // Independently recompute reference SigV4 signature for the generated objectKey
        const canonicalQuery = [
          'X-Amz-Algorithm=AWS4-HMAC-SHA256',
          'X-Amz-Credential=AKIAIOSFODNN7EXAMPLE%2F20261127%2Fauto%2Fs3%2Faws4_request',
          'X-Amz-Date=20261127T120000Z',
          'X-Amz-Expires=600',
          'X-Amz-SignedHeaders=host',
        ].join('&');
        const canonicalReq = [
          'PUT',
          `/avatars-bucket/${res.objectKey}`,
          canonicalQuery,
          'host:123456789.r2.cloudflarestorage.com\n',
          'host',
          'UNSIGNED-PAYLOAD',
        ].join('\n');
        const stringToSign = [
          'AWS4-HMAC-SHA256',
          '20261127T120000Z',
          '20261127/auto/s3/aws4_request',
          crypto.createHash('sha256').update(canonicalReq).digest('hex'),
        ].join('\n');
        const hmac = (k: Buffer | string, d: string) =>
          crypto.createHmac('sha256', k).update(d).digest();
        const signingKey = hmac(
          hmac(hmac(hmac('AWS4wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY', '20261127'), 'auto'), 's3'),
          'aws4_request'
        );
        const expectedSig = crypto.createHmac('sha256', signingKey).update(stringToSign).digest('hex');

        expect(url.searchParams.get('X-Amz-Signature')).toBe(expectedSig);
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe('Sentry Privacy-Conscious Telemetry Adapter', () => {
    it('scrubs PII, guardian emails, birth months, nested objects/arrays, and secret tokens before dispatch', () => {
      const scrubbed = scrubTelemetryPayload({
        message: 'Failed with Bearer eyJhbGciOiJIUzI1NiJ9 and sk_test_12345abc',
        extra: {
          guardian_email: 'parent@example.com',
          birth_year_month: '2014-05',
          authorization: 'Bearer secret-jwt',
          safeField: 'lesson-101',
          nested: {
            password: 'my-secret-password',
            items: [{ access_token: 'tok_123', label: 'ok' }],
          },
        },
      });

      expect(scrubbed.message).not.toContain('sk_test_12345abc');
      expect(scrubbed.message).toContain('[REDACTED_SECRET]');
      expect(scrubbed.extra.guardian_email).toBe('[REDACTED]');
      expect(scrubbed.extra.birth_year_month).toBe('[REDACTED]');
      expect(scrubbed.extra.authorization).toBe('[REDACTED]');
      expect(scrubbed.extra.safeField).toBe('lesson-101');
      expect(scrubbed.extra.nested.password).toBe('[REDACTED]');
      expect(scrubbed.extra.nested.items[0].access_token).toBe('[REDACTED]');
      expect(scrubbed.extra.nested.items[0].label).toBe('ok');
    });

    it('remains disabled when DSN is sanitized or missing and dispatches scrubbed events when configured', async () => {
      const disabled = createTelemetryAdapter({
        SENTRY_DSN: 'https://sanitized_public_key@o000000.ingest.sentry.io/0000000',
      });
      expect(disabled.enabled).toBe(false);

      const fetchSpy = vi
        .spyOn(globalThis, 'fetch')
        .mockResolvedValue(new Response(JSON.stringify({ id: 'evt_1' }), { status: 200 }));

      const active = new SentryTelemetryAdapter('https://abc123@o111.ingest.sentry.io/999', 'staging');
      expect(active.enabled).toBe(true);
      const res = await active.captureEvent({
        message: 'Unhandled exception with re_secret123',
        level: 'error',
        environment: 'staging',
        extra: { token_hash: 'deadbeef' },
      });

      expect(res.dispatched).toBe(true);
      expect(res.scrubbedEvent.message).toContain('[REDACTED_SECRET]');
      expect(res.scrubbedEvent.extra?.token_hash).toBe('[REDACTED]');
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('Malware Scanning Worker & Fail-Closed Download Gate', () => {
    it('evaluates CLEAN, INFECTED, and SCAN_ERROR outcomes and blocks downloads unless CLEAN', async () => {
      const service = new MalwareScanService(new LocalMockMalwareScannerAdapter());

      expect(service.canDownload('PENDING_SCAN')).toBe(false);

      const clean = await service.evaluateUpload({
        bucketName: 'learnova-staging-submissions',
        objectKey: 'user-1/essay.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 2048,
      });
      expect(clean.status).toBe('CLEAN');
      expect(service.canDownload(clean.status)).toBe(true);

      const infected = await service.evaluateUpload({
        bucketName: 'learnova-staging-submissions',
        objectKey: 'user-1/eicar-test.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 1024,
      });
      expect(infected.status).toBe('INFECTED');
      expect(service.canDownload(infected.status)).toBe(false);

      const scanErr = await service.evaluateUpload({
        bucketName: 'learnova-staging-submissions',
        objectKey: 'user-1/scan-timeout.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 1024,
      });
      expect(scanErr.status).toBe('SCAN_ERROR');
      expect(service.canDownload(scanErr.status)).toBe(false);
    });

    it('fails closed to SCAN_ERROR on HTTP scanner timeout or 5xx error', async () => {
      const fetchSpy = vi
        .spyOn(globalThis, 'fetch')
        .mockRejectedValueOnce(Object.assign(new Error('Aborted'), { name: 'AbortError' }))
        .mockResolvedValueOnce(new Response('Internal Error', { status: 500 }));

      const httpScanner = new HttpMalwareScannerAdapter('https://scanner.learnova.internal', 100);
      const timeoutRes = await httpScanner.scanObject({
        bucketName: 'learnova-staging-courses',
        objectKey: 'user-2/deck.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 4096,
      });
      expect(timeoutRes.status).toBe('SCAN_ERROR');
      expect(timeoutRes.errorReason).toContain('timeout');

      const errRes = await httpScanner.scanObject({
        bucketName: 'learnova-staging-courses',
        objectKey: 'user-2/deck.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 4096,
      });
      expect(errRes.status).toBe('SCAN_ERROR');
      expect(fetchSpy).toHaveBeenCalledTimes(2);
      expect(createMalwareScannerProvider({})).toBeInstanceOf(LocalMockMalwareScannerAdapter);
    });

    it('fails closed to SCAN_ERROR on malformed HTTP 200 verdict and handles Telemetry/Resend failures', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response(JSON.stringify({ status: 'UNKNOWN_VERDICT' }), { status: 200 })
      );
      const httpScanner = new HttpMalwareScannerAdapter('https://scanner.learnova.internal', 100);
      const malformed = await httpScanner.scanObject({
        bucketName: 'learnova-staging-courses',
        objectKey: 'user-2/weird.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 512,
      });
      expect(malformed.status).toBe('SCAN_ERROR');

      vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('network down'));
      const telemetry = new SentryTelemetryAdapter('https://abc123@o111.ingest.sentry.io/999', 'staging');
      const telRes = await telemetry.captureEvent({
        message: 'Failure test',
        level: 'error',
        environment: 'staging',
      });
      expect(telRes.dispatched).toBe(false);

      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response('Bad Request', { status: 400 })
      );
      const resend = new ResendEmailAdapter('re_test_valid_1234', 'noreply@learnova.edu');
      const emailRes = await resend.sendEmail({
        to: 'student@example.com',
        subject: 'Test',
        html: '<p>Hi</p>',
      });
      expect(emailRes.status).toBe('FAILED');
    });
  });
});
