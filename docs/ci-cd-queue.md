# CI/CD 대기열

한 호스트에서 여러 서비스의 에이전트가 동시에 무거운 빌드·배포를 돌리면 메모리와 CPU가 부족해집니다. CI/CD 대기열은 호스트 전체에서 무거운 작업을 한 번에 하나씩, 먼저 요청한 순서대로 실행합니다.

## 작업 감싸기

에이전트나 배포 스크립트는 무거운 명령 앞에 다음을 붙입니다.

```bash
node scripts/ci-queue.mjs run <서비스> ci -- <명령> [인자...]   # 검사·빌드
node scripts/ci-queue.mjs run <서비스> cd -- <명령> [인자...]   # 배포
```

예시:

```bash
node /path/to/kscold-control/scripts/ci-queue.mjs run my-app cd -- pnpm build
```

- 자리가 날 때까지 기다렸다가 명령을 실행하고, 명령의 종료 코드를 그대로 돌려줍니다.
- 서비스명은 글자·숫자·`_ . -`만 쓸 수 있고 64자까지입니다. 명령과 인자, 환경 변수는 대기열에 저장하지 않습니다.
- 대기 중에 `Ctrl+C`로 끊으면 대기가 취소됩니다. 실행 중이면 같은 신호를 명령에 전달합니다.
- 이미 대기열 안에서 실행 중인 명령이 다시 감싸면 줄을 서지 않고 바로 실행합니다(`KSCOLD_CI_ACTIVE`). 그래서 서로를 기다리며 멈추지 않습니다.
- `pnpm deploy:production`은 스스로 `control` 서비스의 `cd` 작업으로 대기열을 거칩니다.

## 상태 확인과 관리

Control 화면의 **CI/CD 대기열**(`/ci-queue`)에서 실행 중인 작업, 기다리는 순서, 최근 기록을 볼 수 있습니다. 시스템 변경 권한이 있으면 다음을 할 수 있습니다.

- 일시 정지 / 다시 시작: 실행 중인 작업은 끝까지 진행되고, 다음 작업부터 멈춥니다.
- 대기 취소: 아직 시작하지 않은 작업만 취소합니다.
- 중단으로 정리: 2분 넘게 연락이 없고 실행 프로세스가 모두 사라진 작업만 정리합니다.

실행 중인 작업을 강제로 끝내는 기능은 없습니다. 명령줄에서도 같은 일을 할 수 있습니다.

```bash
node scripts/ci-queue.mjs status
node scripts/ci-queue.mjs pause
node scripts/ci-queue.mjs resume
node scripts/ci-queue.mjs cancel <ID>
node scripts/ci-queue.mjs resolve <ID>
```

대기열은 실행 사용자 홈의 `~/.local/state/kscold-control/ci-queue/queue.sqlite`에 저장됩니다. Control 백엔드와 에이전트가 같은 사용자로 실행되어야 같은 대기열을 봅니다.
