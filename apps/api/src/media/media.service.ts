import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';
import {
  createStorageAdapter,
  validateObjectKey,
  validateUploadRequest,
  type PresignedDownloadResult,
  type PresignedUploadResult,
  type StorageBucketCategory,
  type StorageProviderAdapter,
} from '../adapters/storage.adapter.js';
import {
  createMalwareScannerProvider,
  type MalwareScannerProvider,
} from '../adapters/malware-scanner.js';
import { MediaRetryCoordinator } from '../adapters/media-retry-queue.js';
import { SupabaseMediaRetryStore } from '../adapters/supabase-media-retry.store.js';
import type { CompleteUploadDto, RequestDownloadUrlDto, RequestUploadUrlDto } from './dto/media-upload.dto.js';

@Injectable()
export class MediaService {
  private readonly logger = new Logger(MediaService.name);
  private readonly storageAdapter: StorageProviderAdapter;
  private readonly scannerProvider: MalwareScannerProvider;
  private readonly retryStore: SupabaseMediaRetryStore;
  private readonly retryCoordinator: MediaRetryCoordinator;

  constructor(
    private readonly databaseService: DatabaseService,
    @Optional() @Inject('STORAGE_ADAPTER') storageAdapter?: StorageProviderAdapter,
    @Optional() @Inject('MALWARE_SCANNER_PROVIDER') scannerProvider?: MalwareScannerProvider,
    @Optional() @Inject('MEDIA_RETRY_COORDINATOR') retryCoordinator?: MediaRetryCoordinator,
    @Optional() @Inject('MEDIA_RETRY_STORE') retryStore?: SupabaseMediaRetryStore
  ) {
    this.storageAdapter = storageAdapter || createStorageAdapter();
    this.scannerProvider = scannerProvider || createMalwareScannerProvider();
    this.retryStore = retryStore || new SupabaseMediaRetryStore(this.databaseService);
    this.retryCoordinator =
      retryCoordinator || new MediaRetryCoordinator(this.scannerProvider, this.retryStore);
  }

  static buildScanIdempotencyKey(bucket: StorageBucketCategory, objectKey: string): string {
    return `media_scan:${bucket}:${objectKey}`;
  }

  async requestUploadUrl(userId: string, dto: RequestUploadUrlDto): Promise<PresignedUploadResult> {
    if (process.env.PUBLIC_UPLOADS_ENABLED === 'true' && process.env.NODE_ENV === 'production') {
      // Public unauthenticated uploads remain prohibited; authenticated flow still validates metadata.
    }

    const validation = validateUploadRequest({
      bucket: dto.bucket,
      filename: dto.filename,
      mimeType: dto.mimeType,
      sizeBytes: dto.sizeBytes,
      ownerId: userId,
    });
    if (!validation.valid) {
      throw new BadRequestException(validation.reason || 'Invalid upload metadata.');
    }

    try {
      return await this.storageAdapter.createPresignedUploadUrl(
        {
          bucket: dto.bucket,
          filename: dto.filename,
          mimeType: dto.mimeType,
          sizeBytes: dto.sizeBytes,
          ownerId: userId,
        },
        300,
        { bindContentHeaders: true }
      );
    } catch (err) {
      this.logger.warn(`Upload presign rejected for user=${userId}: ${err instanceof Error ? err.message : 'unknown'}`);
      throw new BadRequestException(err instanceof Error ? err.message : 'Unable to generate upload URL.');
    }
  }

  async completeUpload(
    userId: string,
    dto: CompleteUploadDto
  ): Promise<{
    idempotencyKey: string;
    bucket: StorageBucketCategory;
    objectKey: string;
    status: string;
    scanStatus: string;
  }> {
    if (!validateObjectKey(dto.objectKey)) {
      throw new BadRequestException('Invalid object key.');
    }

    // Ownership boundary: callers may only complete objects under their own userId prefix.
    if (!dto.objectKey.startsWith(`${userId}/`)) {
      throw new ForbiddenException('Cannot complete upload for an object owned by another user.');
    }

    const metadataCheck = validateUploadRequest({
      bucket: dto.bucket,
      filename: dto.objectKey.split('/').slice(1).join('_') || 'upload.bin',
      mimeType: dto.mimeType,
      sizeBytes: dto.sizeBytes,
      ownerId: userId,
    });
    if (!metadataCheck.valid) {
      throw new BadRequestException(metadataCheck.reason || 'Invalid upload metadata.');
    }

    const idempotencyKey = MediaService.buildScanIdempotencyKey(dto.bucket, dto.objectKey);
    try {
      const { record: job } = await this.retryCoordinator.enqueue({
        idempotencyKey,
        bucket: dto.bucket,
        objectKey: dto.objectKey,
        mimeType: dto.mimeType,
        sizeBytes: dto.sizeBytes,
      });

      return {
        idempotencyKey: job.idempotencyKey,
        bucket: job.bucket,
        objectKey: job.objectKey,
        status: job.status,
        scanStatus: job.scanStatus,
      };
    } catch (err) {
      this.logger.error(
        `Failed to enqueue malware scan for object=${dto.objectKey}: ${err instanceof Error ? err.message : 'unknown'}`
      );
      throw new ServiceUnavailableException('Unable to queue uploaded media for malware verification.');
    }
  }

  async requestDownloadUrl(
    userId: string,
    dto: RequestDownloadUrlDto
  ): Promise<PresignedDownloadResult> {
    if (!validateObjectKey(dto.objectKey)) {
      throw new BadRequestException('Invalid object key.');
    }

    if (!dto.objectKey.startsWith(`${userId}/`) && dto.bucket === 'submissions') {
      throw new ForbiddenException('Private submission media is restricted to its owner.');
    }

    const idempotencyKey = MediaService.buildScanIdempotencyKey(dto.bucket, dto.objectKey);
    const job = await this.retryStore.findByIdempotencyKey(idempotencyKey);

    if (!job || job.scanStatus !== 'CLEAN' || !this.storageAdapter.isDownloadAllowed(job.scanStatus)) {
      const stateLabel = job ? `${job.status}/${job.scanStatus}` : 'UNSCANNED';
      throw new ForbiddenException(
        `Media download blocked until malware verification is CLEAN (current state: ${stateLabel}).`
      );
    }

    return this.storageAdapter.createPresignedDownloadUrl({
      bucket: dto.bucket,
      objectKey: dto.objectKey,
      scanStatus: job.scanStatus,
      expiresInSeconds: dto.expiresInSeconds,
    });
  }
}
