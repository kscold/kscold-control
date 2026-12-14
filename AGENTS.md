# 에이전트 작업 규칙

이 저장소는 **공개 오픈소스**입니다. 누구나 코드와 커밋 기록을 볼 수 있습니다.

## 운영 환경을 특정하는 값은 넣지 않기

아래 값은 코드·테스트·문서·커밋 메시지·PR 본문 어디에도 넣지 않습니다. 실제 값은 `.env`(또는 PM2 환경 변수)로만 받습니다.

- 실제 IP 주소: 공인 IP, 집·회사 IP, 내부망 IP, VPN·Tailscale IP
- MAC 주소, 기기 이름, 열어 둔 포트 번호, 공유기 설정
- 운영 도메인·호스트 이름, 실제 서비스·컨테이너 이름과 배포 구성
- 계정 이름, 이메일, 사용자 홈 경로(`/Users/<이름>` 등)
- 토큰·비밀번호·키 (이건 `.env` 에도 평문으로 커밋하지 않음)

대신 이렇게 씁니다.

- 테스트·예시 IP: 문서용 대역 `192.0.2.x`, `198.51.100.x`, `203.0.113.x`
- 테스트용 사설 주소가 필요하면 일반적인 값(`10.0.0.x` 등)을 쓰고, 실제 내부망 값은 쓰지 않음
- 예시 MAC: `00:00:5E:00:53:xx`, 예시 도메인: `example.com`
- 새 환경 변수를 추가하면 `ecosystem.config.js` 의 `definedEnvironment` 와 `.env.example`(빈 값이나 예시 값)에 함께 추가 — 배포 전 `pnpm check:runtime-contracts` 가 확인함

## 커밋 전 확인

- `node scripts/check-public-source.mjs --staged` 가 커밋하려는 줄에서 실제 IP·MAC·로컬 금지어를 찾습니다. 메인 체크아웃에는 pre-commit 훅으로 걸려 있습니다.
- 로컬 금지어는 `$(git rev-parse --git-common-dir)/public-source-denylist` 에 한 줄씩 둡니다. 이 파일은 커밋되지 않고 작업트리끼리 공유됩니다.
- 정말 필요한 예외 줄에는 `public-source-allow` 를 주석으로 붙이고 PR 에 이유를 적습니다.

## 설치를 맡았을 때

- `docs/installation.md` 순서를 따르고, 단계마다 `pnpm setup:check` 의 ✗ 안내를 처리합니다.

## 그 밖의 규칙

- 기능은 브랜치 → PR → main 머지로 진행합니다.
- 커밋 메시지는 한국어 `feat|fix|refactor(범위): …함` 제목, 빈 줄, `- ` 목록 본문입니다.
- 코드 주석은 한국어로 씁니다.
- 새 파일·폴더 위치와 이름은 `docs/architecture.md` 를 따릅니다. `pnpm check:architecture` 가 검사합니다.
