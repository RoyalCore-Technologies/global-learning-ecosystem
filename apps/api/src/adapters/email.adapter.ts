export interface EmailPayload {
  to: string;
  subject: string;
  html: string;
  text?: string;
  tags?: Array<{ name: string; value: string }>;
}

export interface EmailDispatchResult {
  provider: 'RESEND' | 'LOCAL_MOCK';
  messageId: string;
  status: 'SENT' | 'QUEUED_LOCAL' | 'RATE_LIMITED' | 'FAILED';
  error?: string;
}

export interface EmailProviderAdapter {
  readonly providerName: 'RESEND' | 'LOCAL_MOCK';
  sendEmail(payload: EmailPayload): Promise<EmailDispatchResult>;
}

/**
 * Provider-independent Resend REST v1 email adapter.
 * Uses native fetch so no external SDK dependency is required.
 */
export class ResendEmailAdapter implements EmailProviderAdapter {
  readonly providerName = 'RESEND' as const;

  constructor(
    private readonly apiKey: string,
    private readonly fromAddress: string
  ) {}

  async sendEmail(payload: EmailPayload): Promise<EmailDispatchResult> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);

    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: this.fromAddress,
          to: [payload.to],
          subject: payload.subject,
          html: payload.html,
          text: payload.text,
          tags: payload.tags,
        }),
        signal: controller.signal,
      });

      if (response.status === 429) {
        return {
          provider: 'RESEND',
          messageId: '',
          status: 'RATE_LIMITED',
          error: 'Resend daily or monthly email quota exceeded (HTTP 429).',
        };
      }

      if (!response.ok) {
        return {
          provider: 'RESEND',
          messageId: '',
          status: 'FAILED',
          error: `Resend API returned HTTP ${response.status}`,
        };
      }

      const data = (await response.json()) as { id?: string };
      return {
        provider: 'RESEND',
        messageId: data?.id || `resend_${Date.now()}`,
        status: 'SENT',
      };
    } catch (err: any) {
      return {
        provider: 'RESEND',
        messageId: '',
        status: 'FAILED',
        error: err?.message || 'Resend network error',
      };
    } finally {
      clearTimeout(timeout);
    }
  }
}

/**
 * Local/test email adapter. Stores redacted dispatch records in memory
 * and never logs raw guardian consent tokens or secret links.
 */
export class LocalMockEmailAdapter implements EmailProviderAdapter {
  readonly providerName = 'LOCAL_MOCK' as const;
  public readonly outbox: Array<{
    to: string;
    subject: string;
    messageId: string;
    sentAt: string;
  }> = [];

  async sendEmail(payload: EmailPayload): Promise<EmailDispatchResult> {
    const messageId = `local_email_${Date.now()}_${this.outbox.length + 1}`;
    this.outbox.push({
      to: payload.to,
      subject: payload.subject,
      messageId,
      sentAt: new Date().toISOString(),
    });
    return {
      provider: 'LOCAL_MOCK',
      messageId,
      status: 'QUEUED_LOCAL',
    };
  }
}

export function createEmailAdapter(
  env: Record<string, string | undefined> = process.env
): EmailProviderAdapter {
  const apiKey = env.RESEND_API_KEY?.trim();
  const fromAddress = env.EMAIL_FROM?.trim() || 'Learnova Safety <no-reply@learnova.internal>';

  if (
    apiKey &&
    apiKey.length >= 10 &&
    !apiKey.includes('sanitized') &&
    !apiKey.includes('placeholder')
  ) {
    return new ResendEmailAdapter(apiKey, fromAddress);
  }

  return new LocalMockEmailAdapter();
}
