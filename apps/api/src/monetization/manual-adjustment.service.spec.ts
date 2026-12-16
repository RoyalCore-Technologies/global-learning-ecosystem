import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ForbiddenException, BadRequestException, InternalServerErrorException } from '@nestjs/common';
import { ManualAdjustmentService } from './manual-adjustment.service.js';
import { CreatorLedgerService } from './creator-ledger.service.js';

function createMockAdjustmentDb(options?: { rpcMode?: 'ok' | 'missing_42883' | 'no_rpc' }) {
  const rpcMode = options?.rpcMode ?? 'ok';
  const store = {
    requests: [] as any[],
    creator_ledger_entries: [] as any[],
    system_audit_logs: [] as any[],
  };
  let seq = 1;

  const client: any = {
    rpc:
      rpcMode === 'no_rpc'
        ? undefined
        : vi.fn().mockImplementation(async (fnName: string, params: any) => {
            if (fnName !== 'approve_creator_ledger_adjustment') {
              return { data: null, error: { code: '42883', message: `Unknown RPC ${fnName}` } };
            }
            if (rpcMode === 'missing_42883') {
              return {
                data: null,
                error: {
                  code: '42883',
                  message: 'function public.approve_creator_ledger_adjustment does not exist',
                },
              };
            }
            const req = store.requests.find((r) => r.id === params.p_request_id);
            if (!req) {
              return { data: null, error: { code: '22000', message: 'Request not found' } };
            }
            if (req.status !== 'PENDING_APPROVAL') {
              return { data: null, error: { code: '22000', message: 'Already finalized' } };
            }
            if (params.p_approver_id === req.requested_by || params.p_approver_id === req.creator_id) {
              return { data: null, error: { code: '42501', message: 'Security Violation: Dual-control violated' } };
            }
            const nowIso = new Date().toISOString();
            const ledgerRow = {
              id: `led-adj-${seq++}`,
              creator_id: req.creator_id,
              currency: req.currency,
              amount_minor_units: req.amount_minor_units,
              gross_amount_minor_units: 0,
              platform_fee_minor_units: 0,
              entry_type: 'MANUAL_ADJUSTMENT',
              idempotency_key: `manual_adj:${req.id}`,
              created_at: nowIso,
            };
            store.creator_ledger_entries.push(ledgerRow);
            Object.assign(req, {
              status: 'APPROVED_POSTED',
              approved_by: params.p_approver_id,
              approved_at: nowIso,
              decision_notes: params.p_decision_notes ?? null,
              posted_ledger_entry_id: ledgerRow.id,
              updated_at: nowIso,
            });
            store.system_audit_logs.push({
              actor_id: params.p_approver_id,
              action: 'MANUAL_LEDGER_ADJUSTMENT_APPROVED',
              entity_type: 'CREATOR_LEDGER',
              entity_id: req.id,
            });
            return {
              data: { success: true, request_id: req.id, ledger_entry_id: ledgerRow.id, status: 'APPROVED_POSTED' },
              error: null,
            };
          }),
    from: vi.fn().mockImplementation((table: string) => {
      if (table === 'creator_ledger_adjustment_requests') {
        return {
          insert: vi.fn().mockImplementation((payload: any) => ({
            select: vi.fn().mockReturnValue({
              single: vi.fn().mockImplementation(async () => {
                const row = {
                  id: `adj-req-${seq++}`,
                  requested_at: new Date().toISOString(),
                  created_at: new Date().toISOString(),
                  updated_at: new Date().toISOString(),
                  approved_by: null,
                  approved_at: null,
                  rejected_by: null,
                  rejected_at: null,
                  decision_notes: null,
                  posted_ledger_entry_id: null,
                  ...payload,
                };
                store.requests.push(row);
                return { data: { ...row }, error: null };
              }),
            }),
          })),
          select: vi.fn().mockImplementation(() => {
            const filters: Array<{ col: string; val: any }> = [];
            const exec = () => {
              let rows = [...store.requests];
              for (const f of filters) {
                rows = rows.filter((r) => r[f.col] === f.val);
              }
              return rows;
            };
            const chain: any = {
              eq: vi.fn().mockImplementation((col: string, val: any) => {
                filters.push({ col, val });
                return chain;
              }),
              order: vi.fn().mockImplementation(async () => ({ data: exec(), error: null })),
              single: vi.fn().mockImplementation(async () => ({
                data: exec()[0] ? { ...exec()[0] } : null,
                error: exec()[0] ? null : { message: 'Not found' },
              })),
              maybeSingle: vi.fn().mockImplementation(async () => ({
                data: exec()[0] ? { ...exec()[0] } : null,
                error: null,
              })),
            };
            return chain;
          }),
          update: vi.fn().mockImplementation((payload: any) => {
            const filters: Array<{ col: string; val: any }> = [];
            const apply = () => {
              for (const row of store.requests) {
                if (filters.every((f) => row[f.col] === f.val)) {
                  Object.assign(row, payload);
                  return { ...row };
                }
              }
              return null;
            };
            const chain: any = {
              eq: vi.fn().mockImplementation((col: string, val: any) => {
                filters.push({ col, val });
                return chain;
              }),
              select: vi.fn().mockImplementation(() => ({
                maybeSingle: vi.fn().mockImplementation(async () => ({ data: apply(), error: null })),
              })),
            };
            return chain;
          }),
        };
      }

      if (table === 'creator_ledger_entries') {
        return {
          insert: vi.fn().mockImplementation((payload: any) => ({
            select: vi.fn().mockReturnValue({
              single: vi.fn().mockImplementation(async () => {
                const row = { id: `led-adj-${seq++}`, created_at: new Date().toISOString(), ...payload };
                store.creator_ledger_entries.push(row);
                return { data: row, error: null };
              }),
            }),
          })),
        };
      }

      if (table === 'system_audit_logs') {
        return {
          insert: vi.fn().mockImplementation(async (entry: any) => {
            store.system_audit_logs.push(entry);
            return { error: null };
          }),
        };
      }

      return {};
    }),
  };

  const databaseService: any = {
    getAdminClient: () => client,
    getClient: () => client,
  };

  return { store, databaseService };
}

describe('ManualAdjustmentService (P2.3 Dual-Control Ledger Adjustments)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects unauthorized callers, self-approval, demoted requesters, and approves cleanly under dual-admin control', async () => {
    const { store, databaseService } = createMockAdjustmentDb();
    const activeAdmins = new Set(['admin-req', 'admin-app']);

    const mockEligibility: any = {
      assertIsActiveAdmin: vi.fn().mockImplementation(async (id: string) => {
        if (!activeAdmins.has(id)) {
          throw new ForbiddenException('Active DB administrator required.');
        }
      }),
      isActiveAdminInDb: vi.fn().mockImplementation(async (id: string) => activeAdmins.has(id)),
    };

    const ledgerService = new CreatorLedgerService(databaseService);
    const service = new ManualAdjustmentService(databaseService, mockEligibility, ledgerService);

    // Non-admin blocked
    await expect(
      service.requestAdjustment('student-1', {
        creator_id: 'creator-1',
        currency: 'USD',
        amount_minor_units: 1500,
        reason: 'Unauthorized manual adjustment request',
        source_reference: 'TICKET-1',
      })
    ).rejects.toThrow(ForbiddenException);

    // Admin cannot adjust own creator account
    await expect(
      service.requestAdjustment('admin-req', {
        creator_id: 'admin-req',
        currency: 'USD',
        amount_minor_units: 1500,
        reason: 'Self adjustment attempt on own account',
        source_reference: 'TICKET-2',
      })
    ).rejects.toThrow(ForbiddenException);

    // Rejects invalid minor units / short reason
    await expect(
      service.requestAdjustment('admin-req', {
        creator_id: 'creator-1',
        currency: 'USD',
        amount_minor_units: 0,
        reason: 'Valid long adjustment reason here',
        source_reference: 'TICKET-3',
      })
    ).rejects.toThrow(BadRequestException);

    // Admin 1 requests valid adjustment
    const created = await service.requestAdjustment('admin-req', {
      creator_id: 'creator-1',
      currency: 'USD',
      amount_minor_units: -1500,
      reason: 'Compensating debit for chargeback fee adjustment',
      source_reference: 'RECON-2026-009',
    });
    expect(created.status).toBe('PENDING_APPROVAL');

    // Self-approval by requester rejected
    await expect(service.approveAdjustment('admin-req', created.id)).rejects.toThrow(
      ForbiddenException
    );

    // If requester is demoted before approval, dual-control rejects!
    activeAdmins.delete('admin-req');
    await expect(service.approveAdjustment('admin-app', created.id)).rejects.toThrow(
      ForbiddenException
    );
    activeAdmins.add('admin-req');

    // Distinct active Admin 2 approves -> posts append-only MANUAL_ADJUSTMENT ledger entry & audit log
    const approved = await service.approveAdjustment('admin-app', created.id, {
      decision_notes: 'Confirmed against bank settlement statement.',
    });
    expect(approved.status).toBe('APPROVED_POSTED');
    expect(approved.posted_ledger_entry_id).toBeTruthy();
    expect(store.creator_ledger_entries).toHaveLength(1);
    expect(store.creator_ledger_entries[0].entry_type).toBe('MANUAL_ADJUSTMENT');
    expect(store.creator_ledger_entries[0].amount_minor_units).toBe(-1500);
    expect(store.system_audit_logs.map((l) => l.action)).toEqual([
      'MANUAL_LEDGER_ADJUSTMENT_REQUESTED',
      'MANUAL_LEDGER_ADJUSTMENT_APPROVED',
    ]);

    // Cannot approve or reject a finalized request again
    await expect(service.approveAdjustment('admin-app', created.id)).rejects.toThrow(
      BadRequestException
    );
  });

  it('fails closed when approve_creator_ledger_adjustment RPC is missing (42883) or unavailable', async () => {
    const mockEligibility: any = {
      assertIsActiveAdmin: vi.fn().mockResolvedValue(undefined),
      isActiveAdminInDb: vi.fn().mockResolvedValue(true),
    };

    // Case 1: PostgreSQL / PostgREST 42883 undefined function error
    const { store: s1, databaseService: db42883 } = createMockAdjustmentDb({
      rpcMode: 'missing_42883',
    });
    const svc1 = new ManualAdjustmentService(
      db42883,
      mockEligibility,
      new CreatorLedgerService(db42883)
    );
    const req1 = await svc1.requestAdjustment('admin-req', {
      creator_id: 'creator-1',
      currency: 'USD',
      amount_minor_units: 2000,
      reason: 'Missing RPC test adjustment request',
      source_reference: 'RECON-42883',
    });

    await expect(svc1.approveAdjustment('admin-app', req1.id)).rejects.toThrow(
      InternalServerErrorException
    );
    expect(s1.requests[0].status).toBe('PENDING_APPROVAL');
    expect(s1.requests[0].posted_ledger_entry_id).toBeNull();
    expect(s1.creator_ledger_entries).toHaveLength(0);
    expect(s1.system_audit_logs.map((l) => l.action)).toEqual([
      'MANUAL_LEDGER_ADJUSTMENT_REQUESTED',
    ]);

    // Case 2: Client lacks db.rpc method entirely
    const { store: s2, databaseService: dbNoRpc } = createMockAdjustmentDb({
      rpcMode: 'no_rpc',
    });
    const svc2 = new ManualAdjustmentService(
      dbNoRpc,
      mockEligibility,
      new CreatorLedgerService(dbNoRpc)
    );
    const req2 = await svc2.requestAdjustment('admin-req', {
      creator_id: 'creator-1',
      currency: 'USD',
      amount_minor_units: 3000,
      reason: 'Unavailable RPC interface fail closed test',
      source_reference: 'RECON-NORPC',
    });

    await expect(svc2.approveAdjustment('admin-app', req2.id)).rejects.toThrow(
      InternalServerErrorException
    );
    expect(s2.requests[0].status).toBe('PENDING_APPROVAL');
    expect(s2.creator_ledger_entries).toHaveLength(0);
  });
});
