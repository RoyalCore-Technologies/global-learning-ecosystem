import { describe, it, expect, vi } from 'vitest';
import { ForbiddenException } from '@nestjs/common';
import { CreatorEligibilityService } from './creator-eligibility.service.js';
import type { DatabaseService } from '../database/database.service.js';
import { UserRole } from '@platform/types';

describe('CreatorEligibilityService compensating verification rollback', () => {
  it('deletes orphaned PENDING request when profile update returns 0 rows', async () => {
    const deleteEqSecond = vi.fn().mockResolvedValue({ error: null });
    const deleteEqFirst = vi.fn().mockReturnValue({ eq: deleteEqSecond });
    const deleteMock = vi.fn().mockReturnValue({ eq: deleteEqFirst });

    const db = {
      from: vi.fn().mockImplementation((table: string) => {
        if (table === 'profiles') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: {
                    id: 'adult-1',
                    role: UserRole.STUDENT,
                    age_bracket: 'ADULT',
                    age_assurance_level: 'INSTITUTIONAL_VERIFIED',
                    verification_status: 'NONE',
                    is_banned: false,
                    is_tombstoned: false,
                    birth_year_month: '1990-01',
                  },
                  error: null,
                }),
              }),
            }),
            update: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  eq: vi.fn().mockReturnValue({
                    eq: vi.fn().mockReturnValue({
                      neq: vi.fn().mockReturnValue({
                        select: vi.fn().mockReturnValue({
                          maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
                        }),
                      }),
                    }),
                  }),
                }),
              }),
            }),
          };
        }
        if (table === 'user_safety_settings') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: {
                    birth_year_month: '1990-01',
                    age_assurance_level: 'INSTITUTIONAL_VERIFIED',
                    guardian_id: null,
                  },
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === 'creator_verification_requests') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  order: vi.fn().mockReturnValue({
                    limit: vi.fn().mockReturnValue({
                      maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
                    }),
                  }),
                }),
              }),
            }),
            insert: vi.fn().mockResolvedValue({ error: null }),
            delete: deleteMock,
          };
        }
        const defaultChain: any = {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          order: vi.fn().mockReturnThis(),
          limit: vi.fn().mockReturnThis(),
          maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
          insert: vi.fn().mockResolvedValue({ error: null }),
          then: (resolve: any) => Promise.resolve({ data: [], error: null }).then(resolve),
        };
        return defaultChain;
      }),
    };

    const service = new CreatorEligibilityService({
      getAdminClient: () => db,
      getClient: () => db,
    } as unknown as DatabaseService);

    vi.spyOn(service, 'evaluateUserEligibility').mockResolvedValue({
      user_id: 'adult-1',
      role: UserRole.STUDENT,
      age_bracket: 'ADULT',
      age_assurance_level: 'INSTITUTIONAL_VERIFIED',
      verification_status: 'NONE',
      guardian_consent_status: 'NOT_APPLICABLE',
      can_author_educational_content: true,
      can_publish_paid_courses: false,
      can_access_monetization_earnings: false,
      can_receive_payouts: false,
      overall_status: 'INELIGIBLE',
      summary_message: 'Eligible to apply for creator verification.',
      restriction_codes: [],
    });

    await expect(
      service.applyForCreatorVerification('adult-1', {
        requested_role: UserRole.CREATOR,
        affiliation: 'Test University',
      })
    ).rejects.toThrow(ForbiddenException);

    expect(deleteMock).toHaveBeenCalled();
    expect(deleteEqFirst).toHaveBeenCalledWith('user_id', 'adult-1');
    expect(deleteEqSecond).toHaveBeenCalledWith('status', 'PENDING');
  });
});
