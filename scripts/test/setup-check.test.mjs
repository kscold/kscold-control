import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';

test('새 설치에서 예시 계정, 잘못된 키와 빠진 빌드를 구별하고 비밀값은 출력하지 않음', (t) => {
  const root = mkdtempSync(path.join(tmpdir(), 'control-setup-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(path.join(root, 'scripts'));
  copyFileSync(
    new URL('../setup-check.mjs', import.meta.url),
    path.join(root, 'scripts/setup-check.mjs'),
  );
  const key = Buffer.alloc(32, 7).toString('base64');
  const password = 'only-in-test#not-shown';
  const check = (env) => {
    writeFileSync(path.join(root, '.env'), env.join('\n'));
    // 실제 패키지 매니저나 Docker를 실행하지 않는 격리된 설치 점검이다.
    const result = spawnSync(process.execPath, ['scripts/setup-check.mjs'], {
      cwd: root,
      encoding: 'utf8',
      env: { PATH: '' },
    });
    assert.equal(result.status, 1);
    assert.ok(
      !result.stdout.includes(password) && !result.stdout.includes(key),
    );
    return result.stdout;
  };
  const settings = [
    'SEED_ADMIN_BOOTSTRAP=true',
    `ADMIN_PASSWORD="${password}"`,
    'ADMIN_EMAIL=admin@example.com',
    `CONTROL_MFA_ENCRYPTION_KEY=${key}!`,
  ];
  const missing = check(settings);
  assert.match(missing, /✗ ADMIN_EMAIL/);
  assert.match(missing, /✗ CONTROL_MFA_ENCRYPTION_KEY/);
  assert.match(missing, /✗ 프론트엔드 빌드/);
  mkdirSync(path.join(root, 'apps/frontend/dist'), { recursive: true });
  writeFileSync(
    path.join(root, 'apps/frontend/dist/index.html'),
    '<html></html>',
  );
  const ready = check([
    ...settings.slice(0, 2),
    'ADMIN_EMAIL=admin@example.invalid',
    `CONTROL_MFA_ENCRYPTION_KEY="${key}" # 설치 키`,
  ]);
  assert.match(ready, /✓ ADMIN_EMAIL/);
  assert.match(ready, /✓ ADMIN_PASSWORD/);
  assert.match(ready, /✓ CONTROL_MFA_ENCRYPTION_KEY/);
  assert.match(ready, /✓ 프론트엔드 빌드/);
});
