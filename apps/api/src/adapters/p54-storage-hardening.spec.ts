import { describe, it, expect } from 'vitest';
import {
  R2StorageAdapter,
  LocalMockStorageAdapter,
  createStorageAdapter,
  validateObjectKey,
} from './storage.adapter.js';

describe('P5.4 Storage Hardening — Signed Downloads, TTL Clamp & Fail-Closed Production Guard', () => {
  it('validates safe object keys and rejects traversal, leading slashes, and null bytes', () => {
    expect(validateObjectKey('user-1234/abc-report.pdf')).toBe(true);
    expect(validateObjectKey('../secret/report.pdf')).toBe(false);
    expect(validateObjectKey('user-1234/../other/report.pdf')).toBe(false);
    expect(validateObjectKey('/user-1234/report.pdf')).toBe(false);
    expect(validateObjectKey('user-1234/file\0.pdf')).toBe(false);
    expect(validateObjectKey('only-one-segment.pdf')).toBe(false);
  });

  it('signs R2 GET download URLs only for CLEAN objects and clamps TTL to [60, 900]', async () => {
    const r2 = new R2StorageAdapter(
      'https://test-r2-acct.r2.cloudflarestorage.com',
      'test-access-key-123',
      'test-secret-key-456',
      {
        avatars: 'learnova-prod-avatars',
        courses: 'learnova-prod-courses',
        submissions: 'learnova-prod-submissions',
      }
    );

    await expect(
      r2.createPresignedDownloadUrl({
        bucket: 'submissions',
        objectKey: 'user-1234/essay.pdf',
        scanStatus: 'PENDING_SCAN',
      })
    ).rejects.toThrow(/must be CLEAN/);

    await expect(
      r2.createPresignedDownloadUrl({
        bucket: 'submissions',
        objectKey: 'user-1234/essay.pdf',
        scanStatus: 'INFECTED',
      })
    ).rejects.toThrow(/must be CLEAN/);

    await expect(
      r2.createPresignedDownloadUrl({
        bucket: 'submissions',
        objectKey: 'user-1234/../../etc/passwd',
        scanStatus: 'CLEAN',
      })
    ).rejects.toThrow(/invalid object key/);

    const ok = await r2.createPresignedDownloadUrl({
      bucket: 'submissions',
      objectKey: 'user-1234/essay.pdf',
      scanStatus: 'CLEAN',
      expiresInSeconds: 86400, // clamped to 900s
    });
    expect(ok.provider).toBe('CLOUDFLARE_R2');
    expect(ok.expiresInSeconds).toBe(900);
    expect(ok.downloadUrl).toContain('X-Amz-Expires=900');
    expect(ok.downloadUrl).toContain('X-Amz-Signature=');

    const minClamped = await r2.createPresignedUploadUrl(
      {
        bucket: 'avatars',
        filename: 'avatar.png',
        mimeType: 'image/png',
        sizeBytes: 1024,
        ownerId: 'user-1234',
      },
      10
    );
    expect(minClamped.expiresInSeconds).toBe(60);
  });

  it('enforces scanStatus=CLEAN gate on LocalMockStorageAdapter downloads', async () => {
    const local = new LocalMockStorageAdapter();
    await expect(
      local.createPresignedDownloadUrl({
        bucket: 'submissions',
        objectKey: 'user-1234/doc.pdf',
        scanStatus: 'SCAN_ERROR',
      })
    ).rejects.toThrow(/must be CLEAN/);

    const ok = await local.createPresignedDownloadUrl({
      bucket: 'submissions',
      objectKey: 'user-1234/doc.pdf',
      scanStatus: 'CLEAN',
    });
    expect(ok.downloadUrl).toContain('learnova-local-submissions/user-1234/doc.pdf');
  });

  it('fails closed when STORAGE_REQUIRED=true and R2 credentials are missing or sanitized', () => {
    expect(() =>
      createStorageAdapter({
        NODE_ENV: 'production',
        STORAGE_REQUIRED: 'true',
      })
    ).toThrow(/STORAGE_REQUIRED=true/);

    expect(() =>
      createStorageAdapter({
        STORAGE_REQUIRED: 'true',
        STORAGE_ENDPOINT: 'https://account-id.r2.cloudflarestorage.com',
        STORAGE_ACCESS_KEY_ID: 'sanitized_key',
        STORAGE_SECRET_ACCESS_KEY: 'sanitized_secret',
      })
    ).toThrow(/STORAGE_REQUIRED=true/);
  });
});
