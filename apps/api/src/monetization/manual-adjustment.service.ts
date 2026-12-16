import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { ManualAdjustmentRequestRecord } from '@platform/types';
import { DatabaseService } from '../database/database.service.js';
import { CreatorEligibilityService } from '../creator-eligibility/creator-eligibility.service.js';
import { CreatorLedgerService } from './creator-ledger.service.js';

export interface CreateManualAdjustmentInput {
  creator_id: string;
  currency: string;
  amount_minor_units: number;
  reason: string;
  source_reference: string;
  source_transaction_id?: string | null;
}

export interface ReviewManualAdjustmentInput {
  decision_notes?: string;
}

@Injectable()
export class ManualAdjustmentService {
  private readonly logger = new Logger(ManualAdjustmentService.name);

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly creatorEligibilityService: CreatorEligibilityService,
    private readonly creatorLedgerService: CreatorLedgerService
  ) {}

  async requestAdjustment(
    requesterAdminId: string,
    input: CreateManualAdjustmentInput
  ): Promise<ManualAdjustmentRequestRecord> {
    await this.creatorEligibilityService.assertIsActiveAdmin(requesterAdminId);

    if (!input.creator_id) {
      throw new BadRequestException('creator_id is required.');
    }
    if (input.creator_id === requesterAdminId) {
      throw new ForbiddenException('Administrators cannot request ledger adjustments for their own creator account.');
    }

    const currency = this.creatorLedgerService.normalizeCurrency(input.currency);

    if (!Number.isInteger(input.amount_minor_units) || input.amount_minor_units === 0) {
      throw new BadRequestException('amount_minor_units must be a non-zero integer in minor currency units.');
    }

    const reason = (input.reason || '').trim();
    if (reason.length < 10 || reason.length > 500) {
      throw new BadRequestException('Adjustment reason must be between 10 and 500 characters.');
    }

    const sourceReference = (input.source_reference || '').trim();
    if (sourceReference.length < 3 || sourceReference.length > 160) {
      throw new BadRequestException('source_reference must be between 3 and 160 characters.');
    }

    const db = this.databaseService.getAdminClient();
    const { data: created, error } = await db
      .from('creator_ledger_adjustment_requests')
      .insert({
        creator_id: input.creator_id,
        currency,
        amount_minor_units: input.amount_minor_units,
        reason,
        source_reference: sourceReference,
        source_transaction_id: input.source_transaction_id || null,
        requested_by: requesterAdminId,
        status: 'PENDING_APPROVAL',
      })
      .select('*')
      .single();

    if (error || !created) {
      this.logger.error(`Failed creating manual adjustment request: ${error?.message}`);
      throw new InternalServerErrorException('Failed to create manual adjustment request.');
    }

    await db.from('system_audit_logs').insert({
      actor_id: requesterAdminId,
      action: 'MANUAL_LEDGER_ADJUSTMENT_REQUESTED',
      entity_type: 'CREATOR_LEDGER',
      entity_id: created.id,
      metadata: {
        creator_id: input.creator_id,
        currency,
        amount_minor_units: input.amount_minor_units,
        source_reference: sourceReference,
      },
    });

    return created as ManualAdjustmentRequestRecord;
  }

  async approveAdjustment(
    approverAdminId: string,
    requestId: string,
    input?: ReviewManualAdjustmentInput
  ): Promise<ManualAdjustmentRequestRecord> {
    await this.creatorEligibilityService.assertIsActiveAdmin(approverAdminId);

    const db = this.databaseService.getAdminClient() as any;
    const { data: existing, error: fetchErr } = await db
      .from('creator_ledger_adjustment_requests')
      .select('*')
      .eq('id', requestId)
      .maybeSingle();

    if (fetchErr || !existing) {
      throw new NotFoundException(`Manual adjustment request not found: ${requestId}`);
    }

    if (existing.status !== 'PENDING_APPROVAL') {
      throw new BadRequestException(`Adjustment request already finalized (${existing.status}).`);
    }

    if (existing.requested_by === approverAdminId) {
      throw new ForbiddenException(
        'Security Violation: Self-approval is prohibited. A second active administrator must approve.'
      );
    }

    if (existing.creator_id === approverAdminId) {
      throw new ForbiddenException(
        'Security Violation: Administrators cannot approve adjustments to their own creator ledger.'
      );
    }

    // Re-verify that requester is STILL an active unbanned admin at approval time
    const requesterActive = await this.creatorEligibilityService.isActiveAdminInDb(
      existing.requested_by
    );
    if (!requesterActive) {
      throw new ForbiddenException(
        'Dual-control denied: The original requesting administrator is no longer active.'
      );
    }

    const decisionNotes = input?.decision_notes?.trim() || null;

    if (typeof db.rpc !== 'function') {
      this.logger.error(
        'Fail-closed manual adjustment rejection: database admin client does not expose atomic RPC interface.'
      );
      throw new InternalServerErrorException(
        'Required atomic approval RPC approve_creator_ledger_adjustment is unavailable; failing closed.'
      );
    }

    const { data: rpcData, error: rpcErr } = await db.rpc('approve_creator_ledger_adjustment', {
      p_request_id: requestId,
      p_approver_id: approverAdminId,
      p_decision_notes: decisionNotes,
    });

    if (rpcErr) {
      this.logger.error(
        `approve_creator_ledger_adjustment RPC failed (code=${rpcErr.code || 'unknown'}): ${rpcErr.message}`
      );
      if (rpcErr.code === '42501') {
        throw new ForbiddenException(rpcErr.message || 'Dual-control approval denied by security policy.');
      }
      if (rpcErr.code === '22000') {
        throw new BadRequestException(rpcErr.message || 'Manual adjustment approval state rejected.');
      }
      throw new InternalServerErrorException(
        'Required atomic approval RPC approve_creator_ledger_adjustment is unavailable or failed; manual adjustment not posted.'
      );
    }

    if (!rpcData?.success) {
      throw new InternalServerErrorException(
        'Atomic approval RPC did not confirm success; failing closed.'
      );
    }

    const { data: updated, error: reloadErr } = await db
      .from('creator_ledger_adjustment_requests')
      .select('*')
      .eq('id', requestId)
      .single();

    if (reloadErr || !updated) {
      throw new InternalServerErrorException(
        'Approved adjustment record could not be reloaded after atomic RPC execution.'
      );
    }

    return updated as ManualAdjustmentRequestRecord;
  }

  async rejectAdjustment(
    reviewerAdminId: string,
    requestId: string,
    input?: ReviewManualAdjustmentInput
  ): Promise<ManualAdjustmentRequestRecord> {
    await this.creatorEligibilityService.assertIsActiveAdmin(reviewerAdminId);

    const db = this.databaseService.getAdminClient();
    const { data: existing, error: fetchErr } = await db
      .from('creator_ledger_adjustment_requests')
      .select('*')
      .eq('id', requestId)
      .maybeSingle();

    if (fetchErr || !existing) {
      throw new NotFoundException(`Manual adjustment request not found: ${requestId}`);
    }

    if (existing.status !== 'PENDING_APPROVAL') {
      throw new BadRequestException(`Adjustment request already finalized (${existing.status}).`);
    }

    if (existing.requested_by === reviewerAdminId) {
      throw new ForbiddenException('A second distinct active administrator must reject the request.');
    }

    const nowIso = new Date().toISOString();
    const { data: rejected, error: updErr } = await db
      .from('creator_ledger_adjustment_requests')
      .update({
        status: 'REJECTED',
        rejected_by: reviewerAdminId,
        rejected_at: nowIso,
        decision_notes: input?.decision_notes?.trim() || null,
        updated_at: nowIso,
      })
      .eq('id', requestId)
      .eq('status', 'PENDING_APPROVAL')
      .select('*')
      .maybeSingle();

    if (updErr || !rejected) {
      throw new InternalServerErrorException('Failed to reject manual adjustment request.');
    }

    await db.from('system_audit_logs').insert({
      actor_id: reviewerAdminId,
      action: 'MANUAL_LEDGER_ADJUSTMENT_REJECTED',
      entity_type: 'CREATOR_LEDGER',
      entity_id: requestId,
      metadata: {
        creator_id: existing.creator_id,
        requested_by: existing.requested_by,
        rejected_by: reviewerAdminId,
      },
    });

    return rejected as ManualAdjustmentRequestRecord;
  }

  async listAdjustments(
    adminUserId: string,
    filters?: { creatorId?: string; status?: string }
  ): Promise<ManualAdjustmentRequestRecord[]> {
    await this.creatorEligibilityService.assertIsActiveAdmin(adminUserId);
    const db = this.databaseService.getAdminClient();
    let q = db
      .from('creator_ledger_adjustment_requests')
      .select('*')
      .order('requested_at', { ascending: false });

    if (filters?.creatorId) q = q.eq('creator_id', filters.creatorId);
    if (filters?.status) q = q.eq('status', filters.status);

    const { data, error } = await q;
    if (error) {
      throw new InternalServerErrorException('Failed to retrieve manual adjustment requests.');
    }
    return (data || []) as ManualAdjustmentRequestRecord[];
  }
}
