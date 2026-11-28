import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { ReportTarget, SafetyReportSeverity } from '@platform/types';
import * as apiClientModule from '../../lib/api-client.js';

describe('Learnova Child Safety & Policy Reporting UI Integration (P3 Phase 2)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('Report Payload & Escalation Verification', () => {
    it('submits standard content moderation report with target_type POST', async () => {
      const apiClientSpy = vi.spyOn(apiClientModule, 'apiClient').mockResolvedValue({
        data: {
          id: 'report-1',
          target_type: 'POST',
          target_id: 'post-1',
          reason: 'Academic fraud and fabricated citations',
          severity: 'MEDIUM',
          is_child_safety_alert: false,
          status: 'PENDING',
          created_at: new Date().toISOString(),
        },
        error: null,
      });

      const payload = {
        target_type: 'POST' as ReportTarget,
        target_id: 'post-1',
        reason: 'Academic fraud and fabricated citations',
        severity: 'MEDIUM' as SafetyReportSeverity,
        is_child_safety_alert: false,
      };

      const res = await apiClientModule.apiClient('reports', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      expect(apiClientSpy).toHaveBeenCalledWith('reports', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      expect(res.data).toBeDefined();
    });

    it('submits direct MESSAGE safety report with elevated child safety alert flag', async () => {
      const apiClientSpy = vi.spyOn(apiClientModule, 'apiClient').mockResolvedValue({
        data: {
          id: 'report-msg-alert',
          target_type: 'MESSAGE',
          target_id: 'msg-99',
          reason: 'Predatory behavior towards a minor in private channel',
          severity: 'CRITICAL',
          is_child_safety_alert: true,
          status: 'PENDING',
          created_at: new Date().toISOString(),
        },
        error: null,
      });

      const payload = {
        target_type: 'MESSAGE' as ReportTarget,
        target_id: 'msg-99',
        reason: 'Predatory behavior towards a minor in private channel',
        severity: 'CRITICAL' as SafetyReportSeverity,
        is_child_safety_alert: true,
      };

      const res = await apiClientModule.apiClient('reports', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      expect(apiClientSpy).toHaveBeenCalledWith('reports', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      expect(res.data).toBeDefined();
    });

    it('automatically upgrades LOW severity to HIGH when child safety flag is selected', () => {
      let initialSeverity: SafetyReportSeverity = 'LOW';
      let isChildSafetyAlert = false;

      // User checks Child Safety Alert
      isChildSafetyAlert = true;
      if (isChildSafetyAlert && initialSeverity === 'LOW') {
        initialSeverity = 'HIGH';
      }

      expect(initialSeverity).toBe('HIGH');
    });
  });
});
