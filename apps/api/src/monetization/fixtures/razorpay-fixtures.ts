/**
 * Razorpay Sandbox Synthetic Test Fixtures
 *
 * Strictly synthetic mock payloads for unit and integration testing.
 * Contains ZERO real credentials, live customer data, or active secrets.
 */

export const SYNTHETIC_RAZORPAY_CONFIG = {
  keyId: 'rzp_test_syntheticMockKey123',
  keySecret: 'syntheticMockKeySecret456789',
  webhookSecret: 'syntheticWebhookSecretWhsec987654321',
};

export const MOCK_PAYMENT_LINK_CREATED_RESPONSE = {
  id: 'plink_synthetic_mock_12345678',
  accept_partial: false,
  amount: 49900,
  amount_paid: 0,
  cancelled_at: 0,
  created_at: 1731900000,
  currency: 'INR',
  customer: {
    name: 'Synthetic Learner',
    email: 'synthetic.learner@learnova.test',
  },
  description: 'Learnova Course Enrollment',
  expire_by: 0,
  expired_at: 0,
  first_min_partial_amount: 0,
  notes: {
    user_id: 'usr_synthetic_learner_001',
    tier: 'PRO_LEARNER',
    course_id: 'course_synthetic_math_101',
    provider: 'RAZORPAY',
  },
  notify: {
    sms: false,
    email: false,
  },
  reference_id: 'plink_ref_synthetic_hash_123',
  reminder_enable: false,
  reminders: [],
  short_url: 'https://rzp.io/i/synMockLink',
  status: 'created',
  updated_at: 1731900000,
  user_id: '',
};

export const MOCK_PAYMENT_LINK_PAID_WEBHOOK = {
  entity: 'event',
  account_id: 'acc_synthetic_sandbox',
  event: 'payment_link.paid',
  contains: ['payment_link', 'payment', 'order'],
  payload: {
    payment_link: {
      entity: {
        id: 'plink_synthetic_mock_12345678',
        amount: 49900,
        amount_paid: 49900,
        currency: 'INR',
        status: 'paid',
        reference_id: 'plink_ref_synthetic_hash_123',
        notes: {
          user_id: 'usr_synthetic_learner_001',
          tier: 'PRO_LEARNER',
          course_id: 'course_synthetic_math_101',
        },
      },
    },
    payment: {
      entity: {
        id: 'pay_synthetic_mock_pay_998877',
        amount: 49900,
        currency: 'INR',
        status: 'captured',
        order_id: 'order_synthetic_ord_112233',
        method: 'upi',
        vpa: 'success@razorpay',
        email: 'synthetic.learner@learnova.test',
        contact: '+919999999999',
        fee: 998,
        tax: 180,
        error_code: null,
        error_description: null,
        created_at: 1731900100,
        notes: {
          user_id: 'usr_synthetic_learner_001',
          tier: 'PRO_LEARNER',
        },
      },
    },
    order: {
      entity: {
        id: 'order_synthetic_ord_112233',
        amount: 49900,
        amount_paid: 49900,
        amount_due: 0,
        currency: 'INR',
        receipt: 'rcpt_synthetic_123',
        status: 'paid',
      },
    },
  },
  created_at: 1731900105,
};

export const MOCK_PAYMENT_CAPTURED_WEBHOOK = {
  entity: 'event',
  account_id: 'acc_synthetic_sandbox',
  event: 'payment.captured',
  contains: ['payment'],
  payload: {
    payment: {
      entity: {
        id: 'pay_synthetic_captured_445566',
        amount: 29900,
        currency: 'INR',
        status: 'captured',
        order_id: 'order_synthetic_ord_445566',
        method: 'card',
        card: {
          id: 'card_synthetic_mock_11',
          entity: 'card',
          name: 'Synthetic Learner',
          last4: '1007',
          network: 'Visa',
          type: 'debit',
          sub_type: 'consumer',
        },
        captured: true,
        email: 'synthetic.learner@learnova.test',
        notes: {
          user_id: 'usr_synthetic_card_002',
          tier: 'PRO_LEARNER',
        },
        created_at: 1731900200,
      },
    },
  },
  created_at: 1731900205,
};

export const MOCK_REFUND_FULL_WEBHOOK = {
  entity: 'event',
  account_id: 'acc_synthetic_sandbox',
  event: 'refund.processed',
  contains: ['refund', 'payment'],
  payload: {
    refund: {
      entity: {
        id: 'rfnd_synthetic_full_001',
        amount: 49900,
        currency: 'INR',
        payment_id: 'pay_synthetic_mock_pay_998877',
        status: 'processed',
        speed_processed: 'normal',
        speed_requested: 'normal',
        notes: {
          reason: 'Full learner refund request',
        },
        created_at: 1731900300,
      },
    },
    payment: {
      entity: {
        id: 'pay_synthetic_mock_pay_998877',
        amount: 49900,
        amount_refunded: 49900,
        refund_status: 'full',
        status: 'refunded',
      },
    },
  },
  created_at: 1731900305,
};

export const MOCK_REFUND_PARTIAL_WEBHOOK = {
  entity: 'event',
  account_id: 'acc_synthetic_sandbox',
  event: 'refund.processed',
  contains: ['refund', 'payment'],
  payload: {
    refund: {
      entity: {
        id: 'rfnd_synthetic_partial_002',
        amount: 15000, // Partial: ₹150.00 out of ₹499.00
        currency: 'INR',
        payment_id: 'pay_synthetic_mock_pay_998877',
        status: 'processed',
        speed_processed: 'normal',
        notes: {
          reason: 'Goodwill partial fee adjustment',
        },
        created_at: 1731900400,
      },
    },
    payment: {
      entity: {
        id: 'pay_synthetic_mock_pay_998877',
        amount: 49900,
        amount_refunded: 15000,
        refund_status: 'partial',
        status: 'captured',
      },
    },
  },
  created_at: 1731900405,
};
