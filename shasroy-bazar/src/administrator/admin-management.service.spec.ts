import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminManagementService } from './admin-management.service.js';

describe('Payment channels for the admin (FR-67)', () => {
  const row = (payment_method: string, counts: object) => ({
    payment_method, total: 0, success: 0, failed: 0, refunded: 0, pending: 0, under_review: 0, cancelled: 0, needs_refund: 0, last_transaction_at: null, ...counts,
  });
  let orderRows: object[];

  const load = () => {
    const query = vi.fn(async (sql: string) => (sql.includes('advertising_payment') ? [] : orderRows));
    const none = null as any;
    const service = new AdminManagementService(none, none, none, { query } as any, none);
    return service.getPaymentChannels();
  };

  beforeEach(() => {
    orderRows = [];
    vi.stubEnv('SSLCZ_STORE_ID', 'store');
    vi.stubEnv('SSLCZ_STORE_PASSWORD', 'secret-password');
  });
  afterEach(() => { vi.unstubAllEnvs(); });

  it('counts SSLCommerz payments, also the ones that need a refund', async () => {
    orderRows = [row('SSLCommerz', { total: 4, success: 2, cancelled: 1, needs_refund: 1 }), row('bKash', { total: 1, success: 1 })];
    const { channels } = await load();
    const card = channels.find((c) => c.paymentMethod === 'SSLCommerz')!;
    expect(card.orderPayments).toMatchObject({ total: 4, success: 2, cancelled: 1, needs_refund: 1 });
    expect(card.successRate).toBe(50);
    expect(channels.reduce((sum, c) => sum + c.orderPayments.total, 0)).toBe(5);
  });

  it('counts a refunded payment as one that went through', async () => {
    orderRows = [row('Nagad', { total: 4, success: 2, refunded: 1, failed: 1 })];
    const { channels } = await load();
    expect(channels.find((c) => c.paymentMethod === 'Nagad')!.successRate).toBe(75);
  });

  it('says that SSLCommerz runs in the sandbox, and never shows the store password', async () => {
    const answer = await load();
    expect(answer.gatewayMode).toBe('SANDBOX');
    expect(answer.note).toContain('SSLCommerz sandbox');
    expect(answer.channels.map((c) => [c.paymentMethod, c.integrationStatus])).toContainEqual(['SSLCommerz', 'SANDBOX']);
    expect(answer.channels.map((c) => [c.paymentMethod, c.integrationStatus])).toContainEqual(['bKash', 'SIMULATED']);
    expect(JSON.stringify(answer)).not.toContain('secret-password');
  });

  it('says so when SSLCommerz is not set up on this server', async () => {
    vi.stubEnv('SSLCZ_STORE_PASSWORD', '');
    const answer = await load();
    expect(answer.gatewayMode).toBe('SIMULATED');
    expect(answer.note).toContain('not set up');
    expect(answer.channels.map((c) => [c.paymentMethod, c.integrationStatus])).toContainEqual(['SSLCommerz', 'NOT SET UP']);
  });

  it('does not count a payment that is still open against the success rate', async () => {
    orderRows = [row('SSLCommerz', { total: 3, success: 1, pending: 1, under_review: 1 })];
    const { channels } = await load();
    expect(channels.find((c) => c.paymentMethod === 'SSLCommerz')!.successRate).toBe(100);
  });
});
