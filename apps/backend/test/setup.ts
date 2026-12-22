import 'reflect-metadata';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// 배포는 운영 .env 를 켠 채 이 테스트를 돌림. 운영 설정과 비밀값이 테스트에 섞이지 않도록
// .env.example 에 있는 이름은 모두 비우고 시작함(CI 와 같은 조건).
const example = readFileSync(
  resolve(__dirname, '../../../.env.example'),
  'utf8',
);
for (const [, name] of example.matchAll(/^(?:#\s*)?([A-Z][A-Z0-9_]*)=/gm)) {
  if (name !== 'NODE_ENV') delete process.env[name];
}

// 테스트 전역 설정과 사용자 정의 매처 등록용 파일임.
expect.extend({
  toHaveBeenCalledBefore(received: any, other: any) {
    const receivedCalls = received.mock?.invocationCallOrder || [];
    const otherCalls = other.mock?.invocationCallOrder || [];

    if (receivedCalls.length === 0) {
      return {
        message: () => `expected function to have been called`,
        pass: false,
      };
    }

    if (otherCalls.length === 0) {
      return {
        message: () => `expected other function to have been called`,
        pass: false,
      };
    }

    const pass = receivedCalls[0] < otherCalls[0];

    return {
      message: () =>
        pass
          ? `expected function not to have been called before other function`
          : `expected function to have been called before other function`,
      pass,
    };
  },
});

export {};
