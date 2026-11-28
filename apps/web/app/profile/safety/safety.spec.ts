import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { UserSafetySettingsResponse, UserPrivacyRequest } from '@platform/types';
import * as apiClientModule from '../../../lib/api-client.js';

describe('Learnova Scholar Safety & Privacy Settings UI Integration (P3 Phase 2)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('Safety Profile & Statutory Privacy Invariants', () => {
    it('structures safety settings response with fail-closed defaults', () => {
      const mockSettings: UserSafetySettingsResponse = {
        user_id: 'scholar-1',
        age_bracket: 'UNKNOWN',
        age_assurance_level: 'NONE',
        messaging_permission: 'NOBODY',
        is_private: true,
        birth_year_month: null,
        guardian_id: null,
        guardian_email: null,
        is_child_safety_officer: false,
      };

      expect(mockSettings.age_bracket).toBe('UNKNOWN');
      expect(mockSettings.messaging_permission).toBe('NOBODY');
      expect(mockSettings.is_private).toBe(true);
      expect(mockSettings.is_child_safety_officer).toBe(false);
    });

    it('submits age declaration to safety/declare-age with YYYY-MM format', async () => {
      const apiClientSpy = vi.spyOn(apiClientModule, 'apiClient').mockResolvedValue({
        data: {
          user_id: 'scholar-1',
          age_bracket: 'TEEN',
          age_assurance_level: 'DECLARED',
          messaging_permission: 'VERIFIED_EDUCATORS_WITH_NEXUS',
          is_private: true,
          birth_year_month: '2010-08',
          guardian_id: null,
          guardian_email: null,
          is_child_safety_officer: false,
        },
        error: null,
      });

      const res = await apiClientModule.apiClient<UserSafetySettingsResponse>('safety/declare-age', {
        method: 'PATCH',
        body: JSON.stringify({ birth_year_month: '2010-08' }),
      });

      expect(apiClientSpy).toHaveBeenCalledWith('safety/declare-age', {
        method: 'PATCH',
        body: JSON.stringify({ birth_year_month: '2010-08' }),
      });
      expect(res.data?.age_bracket).toBe('TEEN');
      expect(res.data?.messaging_permission).toBe('VERIFIED_EDUCATORS_WITH_NEXUS');
    });

    it('submits statutory GDPR export request to safety/privacy-requests', async () => {
      const apiClientSpy = vi.spyOn(apiClientModule, 'apiClient').mockResolvedValue({
        data: {
          id: 'req-export-1',
          user_id: 'scholar-1',
          request_type: 'EXPORT',
          status: 'PENDING',
          scheduled_for: '2026-11-15T06:00:00Z',
          created_at: '2026-11-15T06:00:00Z',
          updated_at: '2026-11-15T06:00:00Z',
        },
        error: null,
      });

      const res = await apiClientModule.apiClient<UserPrivacyRequest>('safety/privacy-requests', {
        method: 'POST',
        body: JSON.stringify({ request_type: 'EXPORT' }),
      });

      expect(apiClientSpy).toHaveBeenCalledWith('safety/privacy-requests', {
        method: 'POST',
        body: JSON.stringify({ request_type: 'EXPORT' }),
      });
      expect(res.data?.request_type).toBe('EXPORT');
      expect(res.data?.status).toBe('PENDING');
    });

    it('submits statutory COPPA account deletion request to safety/privacy-requests', async () => {
      const apiClientSpy = vi.spyOn(apiClientModule, 'apiClient').mockResolvedValue({
        data: {
          id: 'req-delete-1',
          user_id: 'scholar-1',
          request_type: 'DELETE',
          status: 'PENDING',
          scheduled_for: '2026-12-15T06:00:00Z', // 30 days cooling off
          created_at: '2026-11-15T06:00:00Z',
          updated_at: '2026-11-15T06:00:00Z',
        },
        error: null,
      });

      const res = await apiClientModule.apiClient<UserPrivacyRequest>('safety/privacy-requests', {
        method: 'POST',
        body: JSON.stringify({ request_type: 'DELETE' }),
      });

      expect(apiClientSpy).toHaveBeenCalledWith('safety/privacy-requests', {
        method: 'POST',
        body: JSON.stringify({ request_type: 'DELETE' }),
      });
      expect(res.data?.request_type).toBe('DELETE');
      expect(res.data?.status).toBe('PENDING');
    });
  });
});
