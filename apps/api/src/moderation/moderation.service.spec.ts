import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ModerationService } from './moderation.service.js';
import { DatabaseService } from '../database/database.service.js';
import { BadRequestException, NotFoundException, ForbiddenException, InternalServerErrorException } from '@nestjs/common';

describe('ModerationService (P3 Phase 2 Remediation)', () => {
  let service: ModerationService;
  let mockDatabaseService: DatabaseService;
  let mockSupabaseClient: any;

  beforeEach(() => {
    mockSupabaseClient = {
      from: vi.fn(),
    };

    mockDatabaseService = {
      getClient: vi.fn().mockReturnValue(mockSupabaseClient),
      getAdminClient: vi.fn().mockReturnValue(mockSupabaseClient),
    } as unknown as DatabaseService;

    service = new ModerationService(mockDatabaseService);
  });

  describe('createReport', () => {
    it('throws BadRequestException when user attempts to report their own user account', async () => {
      await expect(
        service.createReport('user-1', {
          target_type: 'USER',
          target_id: 'user-1',
          reason: 'Self report attempt',
        })
      ).rejects.toThrow(BadRequestException);
    });

    it('throws BadRequestException when duplicate pending report exists', async () => {
      mockSupabaseClient.from.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  maybeSingle: vi.fn().mockResolvedValue({ data: { id: 'existing-rep-1' } }),
                }),
              }),
            }),
          }),
        }),
      });

      await expect(
        service.createReport('reporter-1', {
          target_type: 'POST',
          target_id: 'post-1',
          reason: 'Academic fraud',
        })
      ).rejects.toThrow(BadRequestException);
    });

    it('automatically flags and elevates child safety reports when grooming keywords are detected', async () => {
      const createdAlert = {
        id: 'rep-alert-1',
        reporter_id: 'reporter-1',
        target_type: 'MESSAGE',
        target_id: 'msg-99',
        status: 'PENDING',
        severity: 'HIGH',
        is_child_safety_alert: true,
      };

      const auditInsertMock = vi.fn().mockResolvedValue({ error: null });

      mockSupabaseClient.from.mockImplementation((table: string) => {
        if (table === 'reports') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  eq: vi.fn().mockReturnValue({
                    eq: vi.fn().mockReturnValue({
                      maybeSingle: vi.fn().mockResolvedValue({ data: null }),
                    }),
                  }),
                }),
              }),
            }),
            insert: vi.fn().mockImplementation((payload) => {
              expect(payload.is_child_safety_alert).toBe(true);
              expect(payload.severity).toBe('HIGH');
              return {
                select: vi.fn().mockReturnValue({
                  single: vi.fn().mockResolvedValue({ data: createdAlert, error: null }),
                }),
              };
            }),
          };
        }
        if (table === 'messages') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({ data: { sender_id: 'sender-1' } }),
              }),
            }),
          };
        }
        if (table === 'profiles') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({ data: { age_bracket: 'CHILD' } }),
              }),
            }),
          };
        }
        if (table === 'system_audit_logs') {
          return {
            insert: auditInsertMock,
          };
        }
        return {};
      });

      const res = await service.createReport('reporter-1', {
        target_type: 'MESSAGE',
        target_id: 'msg-99',
        reason: 'Suspicious contact attempting grooming behavior towards a student',
      });

      expect(res.is_child_safety_alert).toBe(true);
      expect(auditInsertMock).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'CHILD_SAFETY_REPORT_FILED',
          performed_by: 'reporter-1',
        })
      );
    });

    it('escalates child safety alerts for multilingual and mixed-language reports', async () => {
      const multilingualReasons = [
        'Reporte urgente de abuso infantil y depredador', // Spanish
        'Signalement de pédophilie et abus sur mineur', // French
        'Verdacht auf Kindesmissbrauch im Chat', // German
        'छात्र के साथ बाल शोषण और दुर्व्यवहार की रिपोर्ट', // Hindi
        'విద్యార్థిపై బాలల లైంగిక వేధింపులు మరియు దుర్వినియోగం', // Telugu
        '紧急举报：发现针对幼童的虐待儿童行为', // Chinese
        'بلاغ عاجل عن استغلال الأطفال واعتداء على قاصر', // Arabic
        '児童虐待および小児性愛の疑いに関する通報', // Japanese
        'Denúncia de abuso infantil e exploração de menor', // Portuguese
        'Mixed text with gr\u200Booming and zero-width spaces', // Obfuscated
      ];

      for (const reason of multilingualReasons) {
        let insertedPayload: any = null;

        mockSupabaseClient.from.mockImplementation((table: string) => {
          if (table === 'reports') {
            return {
              select: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  eq: vi.fn().mockReturnValue({
                    eq: vi.fn().mockReturnValue({
                      eq: vi.fn().mockReturnValue({
                        maybeSingle: vi.fn().mockResolvedValue({ data: null }),
                      }),
                    }),
                  }),
                }),
              }),
              insert: vi.fn().mockImplementation((payload) => {
                insertedPayload = payload;
                return {
                  select: vi.fn().mockReturnValue({
                    single: vi.fn().mockResolvedValue({
                      data: { id: 'rep-multi', ...payload },
                      error: null,
                    }),
                  }),
                };
              }),
            };
          }
          if (table === 'system_audit_logs') {
            return { insert: vi.fn().mockResolvedValue({ error: null }) };
          }
          return {};
        });

        const rep = await service.createReport('reporter-1', {
          target_type: 'POST',
          target_id: 'post-100',
          reason,
        });

        expect(rep.is_child_safety_alert).toBe(true);
        expect(rep.severity).toBe('HIGH');
        expect(insertedPayload.is_child_safety_alert).toBe(true);
      }
    });
  });

  describe('SEC-P2-01: Child Safety Officer Segregation & Specialist Queue Scoping', () => {
    it('strictly excludes child safety alerts from standard administrator queries when isCSO is false', async () => {
      const mockQuery: any = {
        eq: vi.fn().mockReturnThis(),
        order: vi.fn().mockReturnThis(),
        range: vi.fn().mockResolvedValue({
          data: [{ id: 'general-rep-1', is_child_safety_alert: false }],
          count: 1,
          error: null,
        }),
      };

      mockSupabaseClient.from.mockReturnValue({
        select: vi.fn().mockReturnValue(mockQuery),
      });

      const result = await service.getReportsQueue(1, 20, {}, 'admin-1', false);

      expect(result.data.length).toBe(1);
      // SEC-P2-01: General administrators are restricted to is_child_safety_alert = false
      expect(mockQuery.eq).toHaveBeenCalledWith('is_child_safety_alert', false);
    });

    it('allows designated Child Safety Officers to query all child safety alerts', async () => {
      const mockQuery: any = {
        eq: vi.fn().mockReturnThis(),
        order: vi.fn().mockReturnThis(),
        range: vi.fn().mockResolvedValue({
          data: [{ id: 'child-alert-1', is_child_safety_alert: true }],
          count: 1,
          error: null,
        }),
      };

      mockSupabaseClient.from.mockReturnValue({
        select: vi.fn().mockReturnValue(mockQuery),
      });

      const result = await service.getReportsQueue(
        1,
        20,
        { is_child_safety_alert: true },
        'cso-officer-1',
        true
      );

      expect(result.data.length).toBe(1);
      expect(mockQuery.eq).toHaveBeenCalledWith('is_child_safety_alert', true);
    });

    it('allows an assigned specialist who is not a CSO to query only their assigned cases', async () => {
      const specialistUserId = 'spec-user-uuid';
      const mockQuery: any = {
        eq: vi.fn().mockReturnThis(),
        order: vi.fn().mockReturnThis(),
        range: vi.fn().mockResolvedValue({
          data: [
            {
              id: 'assigned-child-alert',
              is_child_safety_alert: true,
              assigned_specialist_id: specialistUserId,
            },
          ],
          count: 1,
          error: null,
        }),
      };

      mockSupabaseClient.from.mockReturnValue({
        select: vi.fn().mockReturnValue(mockQuery),
      });

      const result = await service.getReportsQueue(
        1,
        20,
        { assigned_specialist_id: specialistUserId, is_child_safety_alert: true },
        specialistUserId,
        false // Not a general CSO
      );

      expect(result.data.length).toBe(1);
      expect(mockQuery.eq).toHaveBeenCalledWith('assigned_specialist_id', specialistUserId);
    });

    it('blocks a non-CSO user from retrieving a child safety report not assigned to them via getReportById', async () => {
      mockSupabaseClient.from.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: {
                id: 'child-report-1',
                is_child_safety_alert: true,
                assigned_specialist_id: 'other-specialist-uuid',
              },
              error: null,
            }),
          }),
        }),
      });

      await expect(
        service.getReportById('child-report-1', 'unauthorized-admin', false)
      ).rejects.toThrow(ForbiddenException);
    });

    it('allows an assigned specialist to retrieve their assigned child safety report via getReportById', async () => {
      const specialistId = 'my-specialist-uuid';
      mockSupabaseClient.from.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: {
                id: 'child-report-1',
                is_child_safety_alert: true,
                assigned_specialist_id: specialistId,
              },
              error: null,
            }),
          }),
        }),
      });

      const report = await service.getReportById('child-report-1', specialistId, false);
      expect(report.id).toBe('child-report-1');
    });
  });

  describe('SEC-P2-03: Evidence Preservation on Message Redaction', () => {
    it('creates an immutable forensic snapshot before message content is redacted and logs audit record', async () => {
      const existingReport = {
        id: 'rep-msg-1',
        target_type: 'MESSAGE',
        target_id: 'msg-abusive-id',
        status: 'PENDING',
        is_child_safety_alert: true,
        reason: 'Harassment and grooming attempt',
        severity: 'HIGH',
      };

      const originalMessage = {
        id: 'msg-abusive-id',
        conversation_id: 'conv-1',
        sender_id: 'abusive-user-1',
        content: 'Dangerous predatory text that must be preserved for police',
        is_edited: false,
        created_at: '2026-11-15T00:00:00Z',
      };

      const auditInsertMock = vi.fn().mockImplementation((payload) => {
        if (payload.action === 'FORENSIC_EVIDENCE_SNAPSHOT') {
          expect(payload.payload.original_content).toBe('Dangerous predatory text that must be preserved for police');
          expect(payload.payload.report_id).toBe('rep-msg-1');
          return {
            select: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({ data: { id: 'audit-log-1' }, error: null }),
            }),
          };
        }
        return Promise.resolve({ error: null });
      });

      const msgUpdateMock = vi.fn().mockReturnValue({
        eq: vi.fn().mockResolvedValue({ error: null }),
      });

      mockSupabaseClient.from.mockImplementation((table: string) => {
        if (table === 'reports') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({ data: existingReport, error: null }),
              }),
            }),
            update: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                select: vi.fn().mockReturnValue({
                  single: vi.fn().mockResolvedValue({ data: { ...existingReport, status: 'RESOLVED' }, error: null }),
                }),
              }),
            }),
          };
        }
        if (table === 'messages') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({ data: originalMessage, error: null }),
              }),
            }),
            update: msgUpdateMock,
          };
        }
        if (table === 'system_audit_logs') {
          return {
            insert: auditInsertMock,
          };
        }
        return {};
      });

      const res = await service.resolveReport(
        'rep-msg-1',
        'cso-1',
        {
          status: 'RESOLVED',
          action: 'REMOVE_CONTENT',
          resolution_notes: 'Redacted and evidence preserved.',
        },
        true // CSO authorized
      );

      expect(res.status).toBe('RESOLVED');
      expect(auditInsertMock).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'FORENSIC_EVIDENCE_SNAPSHOT',
          entity_type: 'MESSAGE',
          entity_id: 'msg-abusive-id',
        })
      );
      expect(msgUpdateMock).toHaveBeenCalledWith(
        expect.objectContaining({
          content: '[Message removed by moderation]',
          is_edited: true,
        })
      );
    });

    it('aborts message removal if forensic evidence snapshot insertion fails', async () => {
      const existingReport = {
        id: 'rep-msg-fail',
        target_type: 'MESSAGE',
        target_id: 'msg-fail-id',
        status: 'PENDING',
        is_child_safety_alert: true,
      };

      const originalMessage = {
        id: 'msg-fail-id',
        content: 'Original message content',
      };

      const msgUpdateMock = vi.fn();

      mockSupabaseClient.from.mockImplementation((table: string) => {
        if (table === 'reports') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({ data: existingReport, error: null }),
              }),
            }),
          };
        }
        if (table === 'messages') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({ data: originalMessage, error: null }),
              }),
            }),
            update: msgUpdateMock,
          };
        }
        if (table === 'system_audit_logs') {
          return {
            insert: vi.fn().mockReturnValue({
              select: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({ data: null, error: { message: 'DB Disk Full' } }),
              }),
            }),
          };
        }
        return {};
      });

      await expect(
        service.resolveReport(
          'rep-msg-fail',
          'cso-1',
          { status: 'RESOLVED', action: 'REMOVE_CONTENT' },
          true
        )
      ).rejects.toThrow(InternalServerErrorException);

      // Verify destructive message update was NEVER executed
      expect(msgUpdateMock).not.toHaveBeenCalled();
    });
  });
});
