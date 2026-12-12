import { test, expect } from '@playwright/test';
import {
  preview,
  readOnly,
  expectNoOverflow,
} from '../support/control-preview';

for (const width of [320, 1440]) {
  test(`DNS 복사 거부 후 재시도와 항목별 결과를 구분한다 (${width})`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 810 });
    await preview(page, ['system:read']);
    const copies: string[] = [];
    await page.exposeFunction('testCopy', (text: string) => {
      copies.push(text);
      if (copies.length === 1) throw new Error('denied');
    });
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: Reflect.get(window, 'testCopy') },
      });
    });
    await page.route('/api/nginx/sites', readOnly([]));
    await page.route('/api/nginx/certs', readOnly([]));
    await page.route(
      '/api/nginx/certs/renewal-status',
      readOnly({
        lastRunAt: null,
        trigger: null,
        success: null,
        message: '',
        certs: [],
        renewedDomains: [],
      }),
    );
    await page.route('/api/nginx/dns/ip', readOnly({ ip: '192.0.2.1' }));
    await page.route(
      '/api/nginx/dns/verify-all',
      readOnly([
        {
          domain: 'demo.example.com',
          publicIp: '192.0.2.1',
          allOk: true,
          records: [
            {
              type: 'CNAME',
              host: 'demo',
              value: 'edge.example.com',
              actual: 'edge.example.com',
              status: 'ok',
            },
          ],
        },
      ]),
    );
    await page.goto('/nginx');
    await page.getByRole('button', { name: 'DNS 관리' }).click();
    const address = page.getByRole('button', { name: '서버 공인 IP 복사' });
    const record = page.getByRole('button', { name: 'edge.example.com 복사' });
    await address.click();
    await expect(address).toContainText('복사 실패');
    await expect(record).not.toContainText('복사 실패');
    await address.click();
    await expect(address).toContainText('복사됨');
    await record.click();
    await expect(record).toContainText('복사됨');
    expect(copies).toEqual(['192.0.2.1', '192.0.2.1', 'edge.example.com']);
    await expectNoOverflow(page);
  });
}
