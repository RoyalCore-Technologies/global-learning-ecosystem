'use client';

import React from 'react';
import { useI18n } from '@/lib/i18n';

export function SkipToContentLink() {
  const { t } = useI18n();
  return (
    <a href="#main-content" className="skip-link">
      {t('shell.skipToContent')}
    </a>
  );
}
