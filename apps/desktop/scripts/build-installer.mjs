import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Windows의 npx 실행 경로에 의존하지 않고 빌더가 자신의 버전을 찾도록 실제 경로를 넘긴다.
const cli = fileURLToPath(import.meta.resolve('electron-builder/cli.js'));
execFileSync(process.execPath, [cli, ...process.argv.slice(2)], {
  stdio: 'inherit',
});
