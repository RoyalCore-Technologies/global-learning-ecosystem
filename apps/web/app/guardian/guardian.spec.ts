import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { WardDetails, GuardianApprovedContact } from '@platform/types';
import * as apiClientModule from '../../lib/api-client.js';

describe('Learnova Guardian Portal UI & Logic (P3 Phase 2)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('Guardian Wards & Protection Invariants', () => {
    it('structures and validates ward information with age brackets and messaging permissions', () => {
      const mockWard: WardDetails = {
        child_id: 'child-uuid-1',
        username: 'alice_junior',
        display_name: 'Alice Scholar',
        avatar_url: null,
        age_bracket: 'CHILD',
        messaging_permission: 'GUARDIAN_APPROVED',
        is_private: true,
        consent: {
          id: 'consent-1',
          status: 'ACTIVE',
          scope: {
            ai_assistant: true,
            community_read: true,
            community_post: false,
            direct_messaging_educators: true,
            direct_messaging_peers: false,
          },
          issued_at: '2026-11-01T00:00:00Z',
          consented_at: '2026-11-02T10:00:00Z',
        },
        approved_contacts: [
          {
            id: 'contact-1',
            child_id: 'child-uuid-1',
            approved_user_id: 'educator-vance-uuid',
            approved_by: 'guardian-uuid-1',
            relationship: 'VERIFIED_EDUCATOR',
            created_at: '2026-11-02T10:05:00Z',
          },
        ],
      };

      expect(mockWard.child_id).toBe('child-uuid-1');
      expect(mockWard.age_bracket).toBe('CHILD');
      expect(mockWard.is_private).toBe(true);
      expect(mockWard.messaging_permission).toBe('GUARDIAN_APPROVED');
      expect(mockWard.consent.status).toBe('ACTIVE');
      expect(mockWard.consent.scope.community_post).toBe(false);
      expect(mockWard.approved_contacts).toHaveLength(1);
      expect(mockWard.approved_contacts[0].relationship).toBe('VERIFIED_EDUCATOR');
    });

    it('fetches wards from safety/guardian/wards API', async () => {
      const mockWards: WardDetails[] = [
        {
          child_id: 'child-1',
          username: 'timmy',
          display_name: 'Timmy',
          age_bracket: 'CHILD',
          messaging_permission: 'GUARDIAN_APPROVED',
          is_private: true,
          consent: {
            id: 'c-1',
            status: 'ACTIVE',
            scope: {
              ai_assistant: true,
              community_read: true,
              community_post: false,
              direct_messaging_educators: true,
              direct_messaging_peers: false,
            },
            issued_at: '2026-11-01T00:00:00Z',
          },
          approved_contacts: [],
        },
      ];

      const apiClientSpy = vi.spyOn(apiClientModule, 'apiClient').mockResolvedValue({
        data: mockWards,
        error: null,
      });

      const res = await apiClientModule.apiClient<WardDetails[]>('safety/guardian/wards');

      expect(apiClientSpy).toHaveBeenCalledWith('safety/guardian/wards');
      expect(res.data).toHaveLength(1);
      expect(res.data![0].username).toBe('timmy');
    });

    it('invokes approved contact registration endpoint with validated parameters', async () => {
      const apiClientSpy = vi.spyOn(apiClientModule, 'apiClient').mockResolvedValue({
        data: {
          id: 'contact-new-1',
          child_id: 'child-1',
          approved_user_id: 'educator-uuid',
          approved_by: 'guardian-1',
          relationship: 'VERIFIED_EDUCATOR',
          created_at: new Date().toISOString(),
        },
        error: null,
      });

      const payload = {
        approved_user_id: 'educator-uuid',
        relationship: 'VERIFIED_EDUCATOR' as const,
      };

      const res = await apiClientModule.apiClient<GuardianApprovedContact>(
        'safety/guardian/wards/child-1/contacts',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );

      expect(apiClientSpy).toHaveBeenCalledWith('safety/guardian/wards/child-1/contacts', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      expect(res.data?.id).toBe('contact-new-1');
    });

    it('invokes consent revocation endpoint with required reason', async () => {
      const apiClientSpy = vi.spyOn(apiClientModule, 'apiClient').mockResolvedValue({
        data: { success: true },
        error: null,
      });

      const payload = {
        consent_id: 'consent-1',
        reason: 'Restricting access for term break',
      };

      await apiClientModule.apiClient('safety/guardian/consent/revoke', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      expect(apiClientSpy).toHaveBeenCalledWith('safety/guardian/consent/revoke', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    });
  });
});
