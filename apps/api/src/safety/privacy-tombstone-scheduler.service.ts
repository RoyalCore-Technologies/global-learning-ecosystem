import { Injectable, Logger } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';

export interface TombstoneBatchSummary {
  claimed: number;
  completed: number;
  failed: number;
}

/**
 * Executes mature DELETE privacy requests (`scheduled_for <= now()`)
 * after their 30-day cooling-off period using atomic optimistic claim updates
 * and the authoritative `execute_user_privacy_tombstone` SQL routine.
 */
@Injectable()
export class PrivacyTombstoneSchedulerService {
  private readonly logger = new Logger(PrivacyTombstoneSchedulerService.name);

  constructor(private readonly databaseService: DatabaseService) {}

  async processDueTombstones(
    options: { limit?: number; now?: Date; staleLeaseMs?: number } = {}
  ): Promise<TombstoneBatchSummary> {
    const limit = Math.max(1, Math.min(options.limit ?? 10, 50));
    const nowDate = options.now ?? new Date();
    const nowIso = nowDate.toISOString();
    const staleBeforeIso = new Date(
      nowDate.getTime() - (options.staleLeaseMs ?? 10 * 60 * 1000)
    ).toISOString();
    const admin = this.databaseService.getAdminClient();

    // Recover abandoned PROCESSING rows from crashed workers before claiming new work
    await admin
      .from('user_privacy_requests')
      .update({
        status: 'PENDING',
        sanitized_failure_code: 'STALE_PROCESSING_RECOVERED',
        updated_at: nowIso,
      })
      .eq('request_type', 'DELETE')
      .eq('status', 'PROCESSING')
      .lte('updated_at', staleBeforeIso);

    const { data: dueRows, error: queryError } = await admin
      .from('user_privacy_requests')
      .select('id, user_id, scheduled_for')
      .eq('request_type', 'DELETE')
      .eq('status', 'PENDING')
      .lte('scheduled_for', nowIso)
      .order('scheduled_for', { ascending: true })
      .limit(limit);

    if (queryError || !Array.isArray(dueRows) || dueRows.length === 0) {
      if (queryError) {
        this.logger.error(`Failed to query due privacy tombstones: ${queryError.message}`);
      }
      return { claimed: 0, completed: 0, failed: 0 };
    }

    let claimed = 0;
    let completed = 0;
    let failed = 0;

    for (const row of dueRows) {
      // Optimistic claim prevents duplicate concurrent execution across worker replicas
      const { data: claimedRow, error: claimError } = await admin
        .from('user_privacy_requests')
        .update({ status: 'PROCESSING', updated_at: nowIso })
        .eq('id', row.id)
        .eq('status', 'PENDING')
        .select('id, user_id')
        .maybeSingle();

      if (claimError || !claimedRow) {
        continue;
      }
      claimed++;

      try {
        const { error: rpcError } = await admin.rpc('execute_user_privacy_tombstone', {
          p_target_user_id: claimedRow.user_id,
        });

        if (rpcError) {
          throw new Error(rpcError.code || 'TOMBSTONE_RPC_FAILED');
        }

        completed++;
        this.logger.log(`Completed privacy tombstone request_id=${claimedRow.id}`);
      } catch (err) {
        failed++;
        const safeCode =
          err instanceof Error ? err.message.slice(0, 64).replace(/[^A-Za-z0-9_:-]/g, '_') : 'TOMBSTONE_ERR';
        await admin
          .from('user_privacy_requests')
          .update({
            status: 'PENDING',
            sanitized_failure_code: safeCode,
            updated_at: new Date().toISOString(),
          })
          .eq('id', claimedRow.id);

        this.logger.error(
          `Privacy tombstone failed for request_id=${claimedRow.id} code=${safeCode}; reset to PENDING for retry.`
        );
      }
    }

    return { claimed, completed, failed };
  }
}
