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
  requiredHeaders?: {
    'Content-Type': string;
    'Content-Length': string;
  };
  expiresInSeconds: number;
  scanStatus: MalwareScanStatus;
}

export interface DownloadSignInput {
  bucket: StorageBucketCategory;
  objectKey: string;
  scanStatus: MalwareScanStatus;
  expiresInSeconds?: number;
}

export interface PresignedDownloadResult {
  provider: 'CLOUDFLARE_R2' | 'LOCAL_MOCK';
  bucketName: string;
  objectKey: string;
  downloadUrl: string;
  expiresInSeconds: number;
}

export interface StorageProviderAdapter {
  readonly providerName: 'CLOUDFLARE_R2' | 'LOCAL_MOCK';
  createPresignedUploadUrl(
    input: UploadValidationInput,
    expiresInSeconds?: number,
    options?: { bindContentHeaders?: boolean }
  ): Promise<PresignedUploadResult>;
  createPresignedDownloadUrl(input: DownloadSignInput): Promise<PresignedDownloadResult>;
  isDownloadAllowed(scanStatus: MalwareScanStatus): boolean;
}

const MIN_PRESIGN_TTL_SECONDS = 60;
const MAX_PRESIGN_TTL_SECONDS = 900;

function clampPresignTtl(expiresInSeconds = 300): number {
  if (!Number.isFinite(expiresInSeconds)) return 300;
  return Math.min(MAX_PRESIGN_TTL_SECONDS, Math.max(MIN_PRESIGN_TTL_SECONDS, Math.round(expiresInSeconds)));
}

/**
 * Validates an existing storage object key before signing a download URL.
 * Rejects path traversal, null bytes, leading slashes, and unexpected characters.
 */
export function validateObjectKey(objectKey: string): boolean {
  if (!objectKey || objectKey.includes('\0') || objectKey.startsWith('/') || objectKey.includes('\\')) {
    return false;
  }
  const segments = objectKey.split('/');
  if (segments.length < 2) return false;
  return segments.every((seg) => seg.length > 0 && seg !== '.' && seg !== '..' && /^[a-zA-Z0-9._-]+$/.test(seg));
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

  private signPresignedUrl(
    method: 'PUT' | 'GET',
    bucketName: string,
    objectKey: string,
    expiresInSeconds: number,
    contentHeaders?: { contentType: string; contentLength: number }
  ): string {
    const safeTtl = clampPresignTtl(expiresInSeconds);
    const parsedEndpoint = new URL(this.endpoint);
    const host = parsedEndpoint.host;
    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
    const dateStamp = amzDate.slice(0, 8);
    const region = 'auto';
    const service = 's3';
    const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
    const canonicalUri = `/${bucketName}/${objectKey}`;

    const signedHeaders =
      method === 'PUT' && contentHeaders
        ? 'content-length;content-type;host'
        : 'host';

    const canonicalHeaders =
      method === 'PUT' && contentHeaders
        ? `content-length:${contentHeaders.contentLength}\ncontent-type:${contentHeaders.contentType}\nhost:${host}\n`
        : `host:${host}\n`;

    const queryParams = new URLSearchParams({
      'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
      'X-Amz-Credential': `${this.accessKeyId}/${credentialScope}`,
      'X-Amz-Date': amzDate,
      'X-Amz-Expires': String(safeTtl),
      'X-Amz-SignedHeaders': signedHeaders,
    });
    queryParams.sort();
    const canonicalQueryString = queryParams.toString();

    const canonicalRequest = [
      method,
      canonicalUri,
      canonicalQueryString,
      canonicalHeaders,
      signedHeaders,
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

    return `${parsedEndpoint.origin}${canonicalUri}?${canonicalQueryString}&X-Amz-Signature=${signature}`;
  }

  async createPresignedUploadUrl(
    input: UploadValidationInput,
    expiresInSeconds = 300,
    options?: { bindContentHeaders?: boolean }
  ): Promise<PresignedUploadResult> {
    const validation = validateUploadRequest(input);
    if (!validation.valid) {
      throw new Error(validation.reason || 'Upload validation failed.');
    }

    const safeTtl = clampPresignTtl(expiresInSeconds);
    const bucketName = this.bucketMap[input.bucket];
    const contentHeaders = options?.bindContentHeaders
      ? { contentType: input.mimeType, contentLength: input.sizeBytes }
      : undefined;
    const uploadUrl = this.signPresignedUrl('PUT', bucketName, validation.objectKey, safeTtl, contentHeaders);

    return {
      provider: 'CLOUDFLARE_R2',
      bucketName,
      objectKey: validation.objectKey,
      uploadUrl,
      ...(options?.bindContentHeaders
        ? {
            requiredHeaders: {
              'Content-Type': input.mimeType,
              'Content-Length': String(input.sizeBytes),
            },
          }
        : {}),
      expiresInSeconds: safeTtl,
      scanStatus: 'PENDING_SCAN',
    };
  }

  async createPresignedDownloadUrl(input: DownloadSignInput): Promise<PresignedDownloadResult> {
    if (!this.isDownloadAllowed(input.scanStatus)) {
      throw new Error(`Download blocked: object scanStatus is '${input.scanStatus}' (must be CLEAN).`);
    }
    if (!validateObjectKey(input.objectKey)) {
      throw new Error('Download blocked: invalid object key.');
    }

    const safeTtl = clampPresignTtl(input.expiresInSeconds);
    const bucketName = this.bucketMap[input.bucket];
    const downloadUrl = this.signPresignedUrl('GET', bucketName, input.objectKey, safeTtl);

    return {
      provider: 'CLOUDFLARE_R2',
      bucketName,
      objectKey: input.objectKey,
      downloadUrl,
      expiresInSeconds: safeTtl,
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

    const safeTtl = clampPresignTtl(expiresInSeconds);
    const bucketName = `learnova-local-${input.bucket}`;
    return {
      provider: 'LOCAL_MOCK',
      bucketName,
      objectKey: validation.objectKey,
      uploadUrl: `http://127.0.0.1:4000/mock-storage/${bucketName}/${validation.objectKey}`,
      expiresInSeconds: safeTtl,
      scanStatus: 'PENDING_SCAN',
    };
  }

  async createPresignedDownloadUrl(input: DownloadSignInput): Promise<PresignedDownloadResult> {
    if (!this.isDownloadAllowed(input.scanStatus)) {
      throw new Error(`Download blocked: object scanStatus is '${input.scanStatus}' (must be CLEAN).`);
    }
    if (!validateObjectKey(input.objectKey)) {
      throw new Error('Download blocked: invalid object key.');
    }

    const safeTtl = clampPresignTtl(input.expiresInSeconds);
    const bucketName = `learnova-local-${input.bucket}`;
    return {
      provider: 'LOCAL_MOCK',
      bucketName,
      objectKey: input.objectKey,
      downloadUrl: `http://127.0.0.1:4000/mock-storage/${bucketName}/${input.objectKey}`,
      expiresInSeconds: safeTtl,
    };
  }
}

export function createStorageAdapter(
  env: Record<string, string | undefined> = process.env
): StorageProviderAdapter {
  const endpoint = env.STORAGE_ENDPOINT?.trim();
  const accessKeyId = env.STORAGE_ACCESS_KEY_ID?.trim();
  const secretAccessKey = env.STORAGE_SECRET_ACCESS_KEY?.trim();
  const storageRequired = env.STORAGE_REQUIRED === 'true';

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

  if (storageRequired) {
    throw new Error(
      'FATAL CONFIGURATION ERROR: STORAGE_REQUIRED=true requires valid Cloudflare R2 storage credentials.'
    );
  }

  return new LocalMockStorageAdapter();
}
