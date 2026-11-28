import * as crypto from 'crypto';

export type StorageBucketCategory = 'avatars' | 'courses' | 'submissions';
export type MalwareScanStatus = 'PENDING_SCAN' | 'CLEAN' | 'INFECTED' | 'SCAN_ERROR';

export interface UploadValidationInput {
  bucket: StorageBucketCategory;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  ownerId: string;
}

export interface UploadValidationResult {
  valid: boolean;
  sanitizedFilename: string;
  objectKey: string;
  reason?: string;
}

export interface PresignedUploadResult {
  provider: 'CLOUDFLARE_R2' | 'LOCAL_MOCK';
  bucketName: string;
  objectKey: string;
  uploadUrl: string;
  expiresInSeconds: number;
  scanStatus: MalwareScanStatus;
}

export interface StorageProviderAdapter {
  readonly providerName: 'CLOUDFLARE_R2' | 'LOCAL_MOCK';
  createPresignedUploadUrl(
    input: UploadValidationInput,
    expiresInSeconds?: number
  ): Promise<PresignedUploadResult>;
  isDownloadAllowed(scanStatus: MalwareScanStatus): boolean;
}

const BUCKET_MAX_BYTES: Record<StorageBucketCategory, number> = {
  avatars: 5 * 1024 * 1024, // 5 MB
  submissions: 25 * 1024 * 1024, // 25 MB
  courses: 50 * 1024 * 1024, // 50 MB
};

const BUCKET_ALLOWED_MIME: Record<StorageBucketCategory, readonly string[]> = {
  avatars: ['image/png', 'image/jpeg', 'image/webp'],
  submissions: ['application/pdf', 'text/plain', 'image/png', 'image/jpeg'],
  courses: ['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'video/mp4'],
};

/**
 * Validates file size, MIME type, and sanitizes filenames against path traversal
 * and control characters.
 */
export function validateUploadRequest(input: UploadValidationInput): UploadValidationResult {
  if (!input.ownerId || !/^[a-zA-Z0-9_-]{4,64}$/.test(input.ownerId)) {
    return {
      valid: false,
      sanitizedFilename: '',
      objectKey: '',
      reason: 'Invalid owner identifier.',
    };
  }

  if (!Number.isFinite(input.sizeBytes) || input.sizeBytes <= 0) {
    return {
      valid: false,
      sanitizedFilename: '',
      objectKey: '',
      reason: 'File size must be greater than zero bytes.',
    };
  }

  const maxBytes = BUCKET_MAX_BYTES[input.bucket];
  if (input.sizeBytes > maxBytes) {
    return {
      valid: false,
      sanitizedFilename: '',
      objectKey: '',
      reason: `File exceeds ${Math.round(maxBytes / (1024 * 1024))}MB limit for ${input.bucket}.`,
    };
  }

  const normalizedMime = input.mimeType.toLowerCase().trim();
  if (!BUCKET_ALLOWED_MIME[input.bucket].includes(normalizedMime)) {
    return {
      valid: false,
      sanitizedFilename: '',
      objectKey: '',
      reason: `MIME type '${normalizedMime}' is not permitted for ${input.bucket}.`,
    };
  }

  // Strip directory components, null bytes, and unsafe characters
  const baseName = input.filename
    .replace(/\0/g, '')
    .split(/[/\\]/)
    .pop() || 'upload';

  const sanitizedFilename = baseName
    .replace(/\.\.+/g, '.')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/^[._-]+/, '')
    .slice(0, 120) || 'file';

  const uniquePrefix = crypto.randomUUID();
  const objectKey = `${input.ownerId}/${uniquePrefix}-${sanitizedFilename}`;

  return {
    valid: true,
    sanitizedFilename,
    objectKey,
  };
}

/**
 * Cloudflare R2 / S3-compatible storage adapter using AWS Signature Version 4
 * presigned URLs via Node.js built-in crypto (zero external SDK dependencies).
 */
export class R2StorageAdapter implements StorageProviderAdapter {
  readonly providerName = 'CLOUDFLARE_R2' as const;

  constructor(
    private readonly endpoint: string,
    private readonly accessKeyId: string,
    private readonly secretAccessKey: string,
    private readonly bucketMap: Record<StorageBucketCategory, string>
  ) {}

  isDownloadAllowed(scanStatus: MalwareScanStatus): boolean {
    return scanStatus === 'CLEAN';
  }

  async createPresignedUploadUrl(
    input: UploadValidationInput,
    expiresInSeconds = 300
  ): Promise<PresignedUploadResult> {
    const validation = validateUploadRequest(input);
    if (!validation.valid) {
      throw new Error(validation.reason || 'Upload validation failed.');
    }

    const bucketName = this.bucketMap[input.bucket];
    const parsedEndpoint = new URL(this.endpoint);
    const host = parsedEndpoint.host;
    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
    const dateStamp = amzDate.slice(0, 8);
    const region = 'auto';
    const service = 's3';
    const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
    const canonicalUri = `/${bucketName}/${validation.objectKey}`;

    const queryParams = new URLSearchParams({
      'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
      'X-Amz-Credential': `${this.accessKeyId}/${credentialScope}`,
      'X-Amz-Date': amzDate,
      'X-Amz-Expires': String(expiresInSeconds),
      'X-Amz-SignedHeaders': 'host',
    });
    queryParams.sort();
    const canonicalQueryString = queryParams.toString();

    const canonicalRequest = [
      'PUT',
      canonicalUri,
      canonicalQueryString,
      `host:${host}\n`,
      'host',
      'UNSIGNED-PAYLOAD',
    ].join('\n');

    const stringToSign = [
      'AWS4-HMAC-SHA256',
      amzDate,
      credentialScope,
      crypto.createHash('sha256').update(canonicalRequest).digest('hex'),
    ].join('\n');

    const hmac = (key: Buffer | string, data: string) =>
      crypto.createHmac('sha256', key).update(data).digest();

    const signingKey = hmac(
      hmac(hmac(hmac(`AWS4${this.secretAccessKey}`, dateStamp), region), service),
      'aws4_request'
    );
    const signature = crypto
      .createHmac('sha256', signingKey)
      .update(stringToSign)
      .digest('hex');

    const uploadUrl = `${parsedEndpoint.origin}${canonicalUri}?${canonicalQueryString}&X-Amz-Signature=${signature}`;

    return {
      provider: 'CLOUDFLARE_R2',
      bucketName,
      objectKey: validation.objectKey,
      uploadUrl,
      expiresInSeconds,
      scanStatus: 'PENDING_SCAN',
    };
  }
}

export class LocalMockStorageAdapter implements StorageProviderAdapter {
  readonly providerName = 'LOCAL_MOCK' as const;

  isDownloadAllowed(scanStatus: MalwareScanStatus): boolean {
    return scanStatus === 'CLEAN';
  }

  async createPresignedUploadUrl(
    input: UploadValidationInput,
    expiresInSeconds = 300
  ): Promise<PresignedUploadResult> {
    const validation = validateUploadRequest(input);
    if (!validation.valid) {
      throw new Error(validation.reason || 'Upload validation failed.');
    }

    const bucketName = `learnova-local-${input.bucket}`;
    return {
      provider: 'LOCAL_MOCK',
      bucketName,
      objectKey: validation.objectKey,
      uploadUrl: `http://127.0.0.1:4000/mock-storage/${bucketName}/${validation.objectKey}`,
      expiresInSeconds,
      scanStatus: 'PENDING_SCAN',
    };
  }
}

export function createStorageAdapter(
  env: Record<string, string | undefined> = process.env
): StorageProviderAdapter {
  const endpoint = env.STORAGE_ENDPOINT?.trim();
  const accessKeyId = env.STORAGE_ACCESS_KEY_ID?.trim();
  const secretAccessKey = env.STORAGE_SECRET_ACCESS_KEY?.trim();

  if (
    endpoint &&
    accessKeyId &&
    secretAccessKey &&
    !accessKeyId.includes('sanitized') &&
    !secretAccessKey.includes('sanitized') &&
    !endpoint.includes('account-id')
  ) {
    return new R2StorageAdapter(endpoint, accessKeyId, secretAccessKey, {
      avatars: env.STORAGE_BUCKET_AVATARS || 'learnova-staging-avatars',
      courses: env.STORAGE_BUCKET_COURSES || 'learnova-staging-courses',
      submissions: env.STORAGE_BUCKET_SUBMISSIONS || 'learnova-staging-submissions',
    });
  }

  return new LocalMockStorageAdapter();
}
