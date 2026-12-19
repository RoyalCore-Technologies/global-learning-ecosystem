import { describe, it, expect, vi } from 'vitest';
import { ForbiddenException, BadRequestException } from '@nestjs/common';
import { EnrollmentsService } from './enrollments.service.js';
import type { DatabaseService } from '../database/database.service.js';
import type { MonetizationService } from '../monetization/monetization.service.js';

describe('Course Certificates Issuance & Verification', () => {
  it('blocks certificate issuance when course progress is below 100%', async () => {
    const db = { getClient: () => ({}), getAdminClient: () => ({}) } as unknown as DatabaseService;
    const service = new EnrollmentsService(db, {} as MonetizationService);

    vi.spyOn(service, 'getCourseProgress').mockResolvedValue({
      course_id: 'course-1111',
      course_title: 'Distributed Systems',
      enrollment_id: 'enr-1',
      enrolled_at: '2026-01-01T00:00:00.000Z',
      completed_at: null,
      is_completed: false,
      total_lessons: 4,
      completed_lessons: 2,
      progress_percentage: 50,
      completed_lesson_ids: ['l1', 'l2'],
      modules: [],
    });

    await expect(service.getOrIssueCertificate('user-1', 'course-1111')).rejects.toThrow(
      ForbiddenException
    );
  });

  it('issues idempotent signed certificate on 100% completion and verifies against DB', async () => {
    const client = {
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({
              data: { display_name: 'Ada Lovelace', username: 'ada' },
              error: null,
            }),
          }),
        }),
      }),
    };
    const admin = {
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({
              data: {
                id: 'enr-1',
                user_id: 'user-1',
                course_id: 'course-1111',
                progress_percentage: 100,
                completed_at: '2026-02-01T00:00:00.000Z',
                course: { title: 'Distributed Systems' },
              },
              error: null,
            }),
          }),
        }),
      }),
    };

    const service = new EnrollmentsService(
      { getClient: () => client, getAdminClient: () => admin } as unknown as DatabaseService,
      {} as MonetizationService
    );

    vi.spyOn(service, 'getCourseProgress').mockResolvedValue({
      course_id: 'course-1111',
      course_title: 'Distributed Systems',
      enrollment_id: 'enr-1',
      enrolled_at: '2026-01-01T00:00:00.000Z',
      completed_at: '2026-02-01T00:00:00.000Z',
      is_completed: true,
      total_lessons: 4,
      completed_lessons: 4,
      progress_percentage: 100,
      completed_lesson_ids: ['l1', 'l2', 'l3', 'l4'],
      modules: [],
    });

    const cert1 = await service.getOrIssueCertificate('user-1', 'course-1111');
    const cert2 = await service.getOrIssueCertificate('user-1', 'course-1111');

    expect(cert1.verification_code).toBe(cert2.verification_code);
    expect(cert1.verification_code).toMatch(/^LNVA-COURSE-1-[A-F0-9]{12}$/);
    expect(cert1.recipient_name).toBe('Ada Lovelace');

    const verified = await service.verifyCertificate(cert1.verification_code, 'enr-1');
    expect(verified.valid).toBe(true);
    expect(verified.course_title).toBe('Distributed Systems');

    await expect(service.verifyCertificate('LNVA-COURSE-1-000000000000', 'enr-1')).rejects.toThrow(
      ForbiddenException
    );
    await expect(service.verifyCertificate('', '')).rejects.toThrow(BadRequestException);
  });

  it('rejects REVOKED persisted certificates during issuance and verification and supports admin revocation', async () => {
    const logInsert = vi.fn().mockResolvedValue({ error: null });
    const updateSingle = vi.fn().mockResolvedValue({
      data: {
        id: 'cert-uuid-1',
        verification_code: 'LNVA-COURSE-1-ABCDEF123456',
        status: 'REVOKED',
        revoked_at: '2026-03-01T00:00:00.000Z',
        revoked_reason: 'Plagiarism confirmed',
      },
      error: null,
    });

    const admin = {
      from: vi.fn((table: string) => {
        if (table === 'course_certificates') {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: {
                    id: 'cert-uuid-1',
                    enrollment_id: 'enr-1',
                    status: 'REVOKED',
                    revoked_at: '2026-03-01T00:00:00.000Z',
                    revoked_reason: 'Plagiarism confirmed',
                  },
                  error: null,
                }),
              }),
            }),
            update: () => ({
              eq: () => ({
                select: () => ({
                  maybeSingle: updateSingle,
                }),
              }),
            }),
          };
        }
        if (table === 'certificate_verification_logs') {
          return { insert: logInsert };
        }
        return {};
      }),
    };

    const client = {
      from: vi.fn().mockReturnValue({
        select: () => ({
          eq: () => ({
            maybeSingle: vi.fn().mockResolvedValue({
              data: { display_name: 'Ada Lovelace', username: 'ada' },
              error: null,
            }),
          }),
        }),
      }),
    };

    const service = new EnrollmentsService(
      { getClient: () => client, getAdminClient: () => admin } as unknown as DatabaseService,
      {} as MonetizationService
    );

    vi.spyOn(service, 'getCourseProgress').mockResolvedValue({
      course_id: 'course-1111',
      course_title: 'Distributed Systems',
      enrollment_id: 'enr-1',
      enrolled_at: '2026-01-01T00:00:00.000Z',
      completed_at: '2026-02-01T00:00:00.000Z',
      is_completed: true,
      total_lessons: 4,
      completed_lessons: 4,
      progress_percentage: 100,
      completed_lesson_ids: ['l1', 'l2', 'l3', 'l4'],
      modules: [],
    });

    await expect(service.getOrIssueCertificate('user-1', 'course-1111')).rejects.toThrow(
      /revoked/i
    );
    await expect(service.verifyCertificate('LNVA-COURSE-1-ABCDEF123456')).rejects.toThrow(
      /revoked/i
    );
    expect(logInsert).toHaveBeenCalledWith(
      expect.objectContaining({
        certificate_id: 'cert-uuid-1',
        outcome: 'REVOKED',
      })
    );

    const revoked = await service.revokeCertificate('cert-uuid-1', 'admin-1', 'Plagiarism confirmed');
    expect(revoked.status).toBe('REVOKED');
  });
});
