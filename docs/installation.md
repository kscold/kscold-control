# 소스에서 설치하기

설치 파일로 시작한다면 [설치 마법사 안내](../README.md#one-click-install-macos--windows--linux)를 참고하세요. 아래는 새 소스 설치 기준입니다. 기존 설치의 환경 파일이나 암호화 키를 덮어쓰지 마세요.

1. Node.js 26.15.0 이상 26.x LTS, 루트 `package.json`에 지정된 pnpm, PostgreSQL을 준비하세요. Docker 관리 기능과 설치 마법사는 실행 중인 Docker가 필요합니다.
2. 저장소 루트에서 `pnpm install --frozen-lockfile`을 실행하세요. 새 설치에만 `.env.example`을 `.env`로 복사합니다.
3. 전용 데이터베이스를 만들고 `DATABASE_URL`에 PostgreSQL 연결 주소를 넣으세요. `FRONTEND_URL`도 접속할 주소에 맞춥니다.
4. 새 설치에서는 비공개 터미널에서 `pnpm setup:check --secrets`로 값을 생성해 `JWT_SECRET`, `CONTROL_MFA_ENCRYPTION_KEY`, `KEY_MANAGEMENT_ENCRYPTION_KEY`를 채우세요. 비밀값은 저장소, 채팅, 로그에 남기지 않습니다. 기존 키를 바꾸면 저장된 인증 정보와 운영 키를 읽지 못할 수 있습니다.
5. 처음 관리자를 만들 때만 `ADMIN_EMAIL`, `ADMIN_PASSWORD`를 설정하고 `SEED_ADMIN_BOOTSTRAP=true`로 두세요. 첫 로그인 및 OTP 등록 뒤에는 이 옵션을 끄고 초기 비밀번호를 환경에서 제거하세요.
6. `pnpm build` 뒤 `pnpm setup:check`를 실행합니다. 실패한 항목은 안내에 따라 고친 뒤 다시 확인합니다. Docker 점검은 데몬 연결 여부를, DB 점검은 포트 응답만 확인합니다.
7. 개발 환경에서는 `pnpm migrate:database`로 DB 로그인과 테이블 생성을 확인하고 `pnpm dev`로 실행합니다. 기본 화면은 [로컬 제어판](http://localhost:3000)입니다.
8. 운영 배포는 [운영 절차](../README.md#production-deployment)를 따릅니다. 원격과 일치하는 깨끗한 `main`에서 `pnpm deploy:production`만 실행하세요. 검사, 빌드, 마이그레이션과 배포 후 상태 확인을 포함합니다.
