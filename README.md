# kscold-control

A self-hosted infrastructure governance panel for managing Docker containers, Nginx, SSL certificates, AI coding assistants (Claude Code · OpenAI Chat API · Codex CLI), source repositories, and system monitoring — all from a single web interface.

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-24_LTS-green)](https://nodejs.org)
[![pnpm](https://img.shields.io/badge/pnpm-workspace-orange)](https://pnpm.io)
[![NestJS](https://img.shields.io/badge/NestJS-11-red)](https://nestjs.com)
[![React](https://img.shields.io/badge/React-18-61DAFB)](https://react.dev)
[![Release](https://img.shields.io/github/v/release/kscold/kscold-control)](https://github.com/kscold/kscold-control/releases)

운영 설정과 공개 소스는 분리합니다. 개인 프로젝트·계정·도메인은 예시에 넣지 않으며,
실제 대상과 권한은 각 설치의 DB 및 비공개 설정에서 관리합니다. [보안 정책 / Security](SECURITY.md)

네트워크 상태·재시도·민감정보 없는 오류 수집 안내:
[운영 진단 / Operational Diagnostics](docs/operations-diagnostics.md)

---

## Features

| Category        | Capabilities                                                                                  |
| --------------- | --------------------------------------------------------------------------------------------- |
| **AI Terminal** | Claude Code workspace · Claude Chat · OpenAI Chat API (GPT-4o) · OpenAI Codex CLI — multi-tab |
| **Docker**      | Container lifecycle, real-time log streaming, archive log viewer                              |
| **Nginx**       | Virtual host management, SSL issuance & renewal (Let's Encrypt)                               |
| **Repository**  | Resumable SHA-256 uploads, atomic publish, version snapshots, diff viewer, file browser       |
| **Audit**       | AOP-based automatic audit log, CSV export, actor/target insights                              |
| **Security**    | IP ban management, JWT RBAC, permission guards                                                |
| **Key Vault**   | DB-driven targets, encrypted `.env` backups, GCP/SSH versioned deploys                        |
| **Logs**        | Unified viewer — backend · PM2 · Nginx · Docker · blog container logs                         |
| **Network**     | Topology graph (React Flow) of running services only, UPnP port management                    |
| **Storage**     | Mac disk, Docker VM disk with one-click trim, container layers, idle images/volumes, folders  |
| **Maintenance** | Daily cleanup of finished git worktrees with local-file backup and run history                |
| **Backups**     | DB-managed MongoDB backup targets, per-target daily schedule, retention pruning, run history  |
| **System**      | Real-time CPU / memory / disk, Nginx status, host info                                        |

---

## Architecture

```
kscold-control/
├── apps/
│   ├── backend/              # NestJS (Clean Architecture)
│   │   └── src/
│   │       ├── auth/             # JWT authentication & RBAC
│   │       ├── claude-chat/      # Claude Code & Chat WebSocket gateway
│   │       ├── openai-chat/      # OpenAI Chat API & Codex CLI gateway
│   │       ├── terminal/         # PTY sessions (node-pty + Socket.io)
│   │       ├── docker/           # Dockerode integration
│   │       ├── nginx/            # Nginx config & SSL (certbot)
│   │       ├── logs/             # Unified log reader
│   │       ├── repository/       # Source version management
│   │       ├── audit/            # AOP audit interceptor
│   │       ├── key-management/   # Multi-target secret stores, encrypted backups, deployment
│   │       ├── backup/           # Backup targets, scheduler, run history
│   │       └── security/         # IP ban
│   └── frontend/             # React 18 + Vite + Tailwind CSS
│       └── src/
│           ├── features/         # Feature-Sliced Design (FSD)
│           │   ├── claude-chat/
│           │   ├── openai-chat/
│           │   ├── terminal/
│           │   ├── docker/
│           │   └── ...
│           ├── widgets/          # Compositions of multiple features
│           └── pages/            # One slice per route
├── nginx/                    # Nginx config templates
├── scripts/                  # Utility shell scripts
└── .env.example              # Environment variable reference
```

**Backend** — Domain → Application → Presentation (Clean Architecture)  
**Frontend** — Feature-Sliced Design (FSD): entities / features / widgets / pages  
**Realtime** — Socket.io namespaces: `/terminal` · `/claude-chat` · `/openai-chat`  
**Package manager** — pnpm workspaces + Turborepo

---

## Quick Start

### Prerequisites

| Tool       | Min version   |
| ---------- | ------------- |
| Node.js    | 24 LTS        |
| pnpm       | 10.34.9       |
| PostgreSQL | 14            |
| Docker     | 24 (optional) |

### AI 에이전트로 설치 (소스에서)

Claude Code·Codex 에게 [`docs/ai-setup.md`](docs/ai-setup.md) 를 읽히고 "이대로 설치해 줘"라고 하면 됩니다.
단계마다 `pnpm setup:check` 가 남은 일을 ✗ 와 다음 할 일로 알려 줍니다 (`--secrets` 로 비밀값 생성).

### One-click install (macOS · Windows · Linux)

설치 프로그램(`.dmg` · `.exe` · `.AppImage`/`.deb`)을 받아 실행하면 처음 한 번 설치 마법사가 뜹니다.

1. Docker 확인 — 없거나 꺼져 있으면 설치 안내를 열어 줍니다(Docker Desktop, 리눅스는 Docker Engine).
2. 관리자 계정 — 이메일과 비밀번호(12자 이상). 처음 로그인하면 OTP 등록을 안내합니다.
3. 데이터 폴더·포트·로그인 시 자동 실행, 선택으로 AI 키.
4. 설치 — PostgreSQL 컨테이너(`kscold-control-db`, 이 컴퓨터에서만 열림)를 만들고, DB 구조를 만들고, 서버를 켠 뒤 브라우저로 엽니다.

비밀 키(JWT·OTP·키 관리 암호화)는 자동으로 만들어 앱 데이터 폴더의 설정 파일(본인만 읽기)에 둡니다. 앱은 메뉴 막대·작업 표시줄에 남아 서버를 계속 돌리고, 메뉴에서 열기·다시 시작·로그 폴더·자동 실행을 고를 수 있습니다. 설치본은 nginx 연동을 끄고(`NGINX_CONTAINER` 빈 값) 기록·로그를 데이터 폴더(`CONTROL_DATA_DIR`)에만 씁니다.

설치 프로그램 만들기: GitHub Actions 의 **Desktop installer** 를 수동 실행하거나 `v*` 태그를 올리면 세 운영체제용 파일이 결과물로 올라옵니다. 로컬에서는 저장소 루트에서 `pnpm build` 후 `apps/desktop` 에서 `pnpm dist` 를 실행합니다(그 운영체제용만 만들어집니다).

### Manual development setup

아래는 PostgreSQL과 개발 도구가 준비된 환경의 수동 절차입니다. 빈 데이터베이스는 `pnpm migrate:database` 가 기본 테이블부터 만듭니다.

```bash
git clone https://github.com/kscold/kscold-control.git
cd kscold-control
pnpm install          # install all workspace dependencies
cp .env.example .env  # fill in DATABASE_URL and JWT_SECRET at minimum
pnpm dev              # starts backend :4000 + frontend :3000 in parallel
```

Open [http://localhost:3000](http://localhost:3000).

### Seed admin account

```bash
# 초기 데이터(권한·역할·관리자 계정)는 서버 기동 시 자동으로 시딩된다
```

---

## AI Provider Setup

### Claude Code / Claude Chat

Install the official CLI:

```bash
npm install -g @anthropic-ai/claude-code
```

Authenticate once (`claude login`) or set `ANTHROPIC_API_KEY` in your environment.  
Set `CLAUDE_WORKING_DIR` in `.env` to point to your project root.

### OpenAI Chat API (GPT-4o)

```env
OPENAI_API_KEY=sk-...
OPENAI_MODEL=gpt-4o    # optional, default: gpt-4o
```

### OpenAI Codex CLI

```bash
npm install -g @openai/codex
```

`OPENAI_API_KEY` is shared with the Chat API. Optionally set `CODEX_BIN` to override the binary path.

---

## Environment Variables

| Variable                          | Default                    | Description                               |
| --------------------------------- | -------------------------- | ----------------------------------------- |
| `DATABASE_URL`                    | —                          | PostgreSQL connection string (required)   |
| `JWT_SECRET`                      | —                          | JWT signing secret (required)             |
| `CONTROL_MFA_ENCRYPTION_KEY`      | —                          | Base64 32-byte OTP key (required)         |
| `CONTROL_MFA_REQUIRED_ROLES`      | `admin,super_admin`        | Roles that must enroll an OTP app         |
| `CONTROL_MFA_ISSUER`              | `kscold-control`           | Issuer name shown in OTP apps             |
| `PORT`                            | `4000`                     | Backend HTTP/WS port                      |
| `FRONTEND_URL`                    | `http://localhost:3000`    | CORS allowed origin                       |
| `CONTROL_BIND_HOST`               | `127.0.0.1`                | Address the backend listens on            |
| `CONTROL_TRUSTED_PROXIES`         | `127.0.0.1,::1`            | Proxies allowed to send `X-Real-IP`       |
| `CONTROL_PROXY_SECRET`            | —                          | Shared secret the proxy must also send    |
| `CONTROL_REGISTRATION_ENABLED`    | `false`                    | Open public sign-up (else 404)            |
| `SECURITY_ALLOWLIST`              | —                          | IPs/CIDRs never banned (see below)        |
| `CONTROL_FRONTEND_DIST_PATH`      | built-in `frontend/dist`   | Atomically published production UI path   |
| `NODE_ENV`                        | `development`              | `production` disables TypeORM auto-sync   |
| `CLAUDE_WORKING_DIR`              | `$HOME`                    | Working directory for AI coding sessions  |
| `OPENAI_API_KEY`                  | —                          | OpenAI API key (Chat API + Codex CLI)     |
| `OPENAI_MODEL`                    | `gpt-4o`                   | OpenAI model for Chat API                 |
| `CODEX_BIN`                       | `codex`                    | Path to Codex binary                      |
| `LOG_LEVEL`                       | `info`                     | Winston log level                         |
| `KEY_MANAGEMENT_ENCRYPTION_KEY`   | —                          | Base64 32-byte AES-GCM key for DB secrets |
| `KEY_MANAGEMENT_GCLOUD_PATH`      | `/opt/homebrew/bin/gcloud` | Path to the Google Cloud CLI              |
| `KEY_MANAGEMENT_GH_PATH`          | `/opt/homebrew/bin/gh`     | Path to the GitHub CLI                    |
| `KEY_MANAGEMENT_SSH_PATH`         | `/usr/bin/ssh`             | Path to the OpenSSH client                |
| `KEY_MANAGEMENT_SSH_IDENTITY_DIR` | `$HOME/.ssh`               | Directory containing target SSH keys      |
| `STORAGE_EXTRA_FOLDERS`           | —                          | JSON list of extra folders to measure     |
| `STORAGE_HOST_VOLUME`             | `/System/Volumes/Data`     | Mac volume shown as free space            |
| `COLIMA_DATA_DISK`                | Colima default data disk   | Docker VM disk file to measure            |
| `COLIMA_BIN`                      | `colima`                   | Used for VM `df` and `fstrim`             |
| `STORAGE_TRIM_TIME`               | `05:00`                    | Daily Docker VM trim, `off` to disable    |
| `AUTOMATION_LAUNCHD_PREFIXES`     | —                          | launchd labels shown on 자동 작업         |
| `AUTOMATION_DESCRIPTIONS`         | —                          | JSON names/descriptions per label         |
| `AUTOMATION_RELEASE_DIRS`         | —                          | JSON container release dirs to watch      |

### Login protection

Failed logins are counted per IP and per account (`login_attempts`). An IP with 5 failures in 15 minutes gets a 1-hour nginx ban, 20 in a day goes to the host firewall list, and an account with 10 failures in 15 minutes is locked for 15 minutes. IPv6 addresses are counted per /64.

- Account locks are kept per origin. Failures from the internet never lock logins from the LAN, Tailscale, or an allowlisted address, so an attacker cannot lock the operator out from there.
- Attempts any process or container on the host could send (loopback, the proxy's own address, and internal addresses not confirmed by the proxy secret) have their own lock, so they cannot lock verified LAN and Tailscale logins.
- A request refused only because earlier attempts from the same IP are still being checked is not counted against that IP, so double-submitting a correct password after a few typos does not ban it.
- `SECURITY_ALLOWLIST` entries of /16 (IPv4) or /48 (IPv6) and narrower, plus SSH known IPs, are never IP-banned; their failures only lock that account after 30 tries. Wider entries only protect from bans. A malformed entry stops startup.
- Automatic IP bans and the allowlist exemption only apply when `CONTROL_PROXY_SECRET` is set, because without it a local process can forge `X-Real-IP`. Without the secret only account locks apply, internet logins and LAN logins keep separate locks, LAN and Tailscale logins share theirs with local processes, and the backend logs a warning at startup.
- Manual and automatic firewall entries must be at least /24 (IPv4) or /48 (IPv6) and must not cover an internal, allowlisted, or SSH known address.

#### OpenSSH login allow rules on macOS

Set `SSH_ALLOW_USERS_CONFIG` to a single included file under
`/etc/ssh/sshd_config.d` to display its `AllowUsers` rules in 접속 보안.
Use that exact absolute path for editing so both the backend and helper target
the same file.
Use a file containing only comments and `AllowUsers user@IP-or-CIDR` rules.

To enable editing, an administrator installs `scripts/apply-ssh-allow-users.pl`
as a root-owned executable under a root-controlled directory. Create
`/etc/ssh/kscold-control-allow-users` with owner root and mode `0600`.
Put the managed file's basename on the first line and one existing
`user@IP-or-CIDR` rule for a verified recovery connection on the second.
Grant only the Control service account `NOPASSWD` permission in `visudo` to
run this exact executable without arguments (use `""` in the command entry).
Set `SSH_ALLOW_USERS_HELPER` to the installed executable's absolute path and
`SSH_ALLOW_USERS_PROTECTED_RULE` to the same recovery rule. Keep a local console
available for the initial setup and verify a fresh SSH connection.

Emergency unlock, run on the host (the HTTP API is not used, since the admin may be locked out):

```bash
node --env-file=.env scripts/unlock-login.mjs admin@example.com   # clear the account lock
node --env-file=.env scripts/unlock-login.mjs 203.0.113.7          # clear an IP's strikes and auto-login ban
node --env-file=.env scripts/unlock-login.mjs 2001:db8:1:2::5      # an IPv6 address clears its whole /64
```

Run it from the repository root. Each unlock is written to the backend audit log (`apps/backend/data/audit-log.jsonl`). The nginx ban is removed by the expiry sweep within 5 minutes. The script only reports matching host firewall entries; remove them from the 접속 보안 screen.

## Multi-target Key Management API

Public registration creates a `pending_approval` account with no permissions.
An administrator approves it from **RBAC → Users → 대시보드 + 운영 키 관리자 승인**. The
approved `key_manager` role receives only `dashboard:read`, `secrets:read`,
`secrets:reveal`, `secrets:write`, and `secrets:deploy`.
Target scope is stored separately in `user_key_management_targets`. Global
administrators always see every enabled target; other key managers only see and
operate the targets selected on their RBAC user card. New approvals start with
no target access. An administrator must explicitly assign the allowed targets.

### Read-only user preview

Legacy `admin` and `super_admin` users can select **QA 화면 보기** on a
non-admin user card to inspect the application with that user's current roles.
The preview token expires after 15 minutes. A persistent banner returns to the
original administrator immediately; mutating HTTP requests and all Terminal,
Claude, and Codex WebSocket sessions are rejected server-side during preview.
Each preview start is recorded in the RBAC audit timeline.

Targets are registered in `key_management_targets` for each installation. Public
migrations define structure only; they do not create operator accounts, grant
target access or register production endpoints. Get a JWT and the
current version for the targets granted to that user:

```bash
TOKEN="$(curl -fsS https://control.example.com/api/auth/login \
  -H 'Content-Type: application/json' \
  --data '{"email":"developer@example.com","password":"your-password"}' \
  | jq -r '.accessToken')"

curl -fsS https://control.example.com/api/key-management/targets \
  -H "Authorization: Bearer $TOKEN"
```

Change one key. `secretValue` is the literal text after `=` in the `.env` file.
Use the version returned by the previous request; stale versions return HTTP 409.
GCP versions are numeric, while SSH env versions are full SHA-256 checksums.

```bash
curl -fsS -X PATCH \
  https://control.example.com/api/key-management/targets/projectalpha-production/environment/MY_KEY \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  --data '{"secretValue":"new-value","expectedVersion":"1"}'
```

Replace the complete `.env` without putting its content in command arguments:

```bash
jq -n --rawfile env .env --arg version '1' \
  '{envFile: $env, expectedVersion: $version}' | \
curl -fsS -X PUT \
  https://control.example.com/api/key-management/targets/projectalpha-production/environment \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' --data-binary @-
```

Every PATCH, PUT, and restore first stores the current environment in PostgreSQL
as AES-256-GCM ciphertext. A failed backup aborts the operation before touching
the target. Changes use optimistic version checks, and a second change is blocked
while the previous deployment is active. ProjectAlpha dispatches the exact Secret Manager
version to GitHub Actions. ProjectBeta atomically replaces `.env.production` over SSH,
then runs its existing blue/green readiness and Nginx rollback flow.

For SSH targets, put a passwordless private key at
`$KEY_MANAGEMENT_SSH_IDENTITY_DIR/kscold-control-<credentialRef>`, set mode `0600`,
install its public key in the target account, and pin the host in `known_hosts`.
Passwords and private key contents must never be stored in the target table.

```bash
# Deployment and encrypted-backup ledger
curl -fsS \
  https://control.example.com/api/key-management/targets/projectalpha-production/backups \
  -H "Authorization: Bearer $TOKEN"

# Restore still creates a new pre-change backup and immutable secret version
curl -fsS -X POST \
  https://control.example.com/api/key-management/targets/projectalpha-production/backups/BACKUP_ID/restore \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  --data '{"expectedVersion":"2"}'
```

---

## Backup Management

Dump MongoDB databases that live outside the host (for example MongoDB Atlas)
once a day and delete backups that have outlived their retention period.
Targets are stored in PostgreSQL and managed on the **백업 관리** page
(`/backups`) — no redeploy is needed to add a target or change its schedule.

| Setting        | Default   | Description                                                       |
| -------------- | --------- | ----------------------------------------------------------------- |
| Name           | —         | Identifier and backup directory name; fixed after creation        |
| Connection URI | —         | Only the database in the URI path is dumped; use a read-only user |
| Daily run time | `03:30`   | `HH:mm` in Asia/Seoul, per target                                 |
| Retention days | `10`      | Backups older than this are deleted after a successful run        |
| Dump image     | `mongo:7` | Docker image that provides `mongodump`                            |
| Enabled        | on        | Pauses the schedule; manual runs still work                       |

- **Credentials** — the connection URI is stored as AES-256-GCM ciphertext
  (`KEY_MANAGEMENT_ENCRYPTION_KEY`) and is never returned by the API or shown
  again; the page displays only the host and database. It reaches `mongodump`
  through the environment and a config file inside a throwaway container, never
  as a command-line argument.
- **Schedule** — a one-minute scheduler runs every target whose daily time has
  passed since its last scheduled run, so a backup missed while the server was
  down still runs once it is back. Targets are dumped one at a time.
- **Archives** — written to
  `~/Desktop/server-logs/mongodb-backups/<name>/<UTC timestamp>/dump.archive.gz`
  with owner-only permissions. Old backups are pruned only after a new backup
  succeeds, and the most recent backup is always kept, so a failing target never
  loses its last good copy. Deleting a target removes its settings and history
  but leaves the archives on disk.
- **History** — every run (scheduled or manual, with who started it) is recorded
  and shown on the page. Changes and manual runs are also written to the audit
  log under the `backup` domain.
- **Permissions** — `backup:manage` (administrators) can change targets, run a
  backup, and see every target. `backup:read` alone only opens the page: such a
  user sees just the targets an administrator assigned to them under
  **권한 관리 → 백업 열람 범위**, so a collaborator can watch one project's
  backups without seeing the others.
- **Databases on the same host** — the dump runs in its own container, where
  `localhost` is that container, not the server. For a MongoDB running in
  another container on this host, publish its port and use
  `host.docker.internal:<port>` as the host; loopback addresses are rejected
  when a target is saved.

```bash
# Targets with schedule, last result, and stored backups
curl -H "Authorization: Bearer $TOKEN" \
  http://localhost:4000/api/backups/targets

# Register a target
curl -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"name":"my-app-prod","uri":"mongodb://database.example.com:27017/app","scheduleTime":"03:30","retentionDays":10}' \
  http://localhost:4000/api/backups/targets

# Start a backup now — returns 202 with the run; poll the history for the result
curl -X POST -H "Authorization: Bearer $TOKEN" \
  http://localhost:4000/api/backups/targets/TARGET_ID/run

# Run history (optionally ?targetId=TARGET_ID&limit=30)
curl -H "Authorization: Bearer $TOKEN" \
  http://localhost:4000/api/backups/runs

# Let a backup:read user see specific targets (requires rbac:manage)
curl -X PUT -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"targetIds":["TARGET_ID"]}' \
  http://localhost:4000/api/rbac/users/USER_ID/backup-target-access

# Restore an archive (add --nsFrom/--nsTo to restore into another database)
docker run --rm -i -e MONGODB_URI mongo:7 \
  sh -c 'mongorestore --uri "$MONGODB_URI" --archive --gzip' < dump.archive.gz
```

---

## Storage

The **저장공간** page (`/maintenance`) shows where the Mac's disk went, without
deleting anything.

- **Mac free space** of the data volume.
- **Docker VM disk** — how much the Colima disk file takes on the Mac versus what
  Docker uses inside the VM. Deleting images or containers frees space only inside
  the VM; **공간 반환** runs `fstrim` on `/var/lib/docker` to hand it back to the
  Mac. It does not stop any service. It needs `system:write` and is audited.
- **Space returned on restart** — Mac files the VM still holds open after they were
  deleted (files read through the shared home folder). They come back when the VM
  or the Mac restarts.
- **Inside Docker** — each container's writable layer (flagged above 5 GiB, which
  usually means package caches or logs piled up inside), images no container uses,
  and volumes no container mounts. Use the Docker page to remove them; a volume
  kept on purpose for rollback also shows up here.
- **Large folders** — folders development tools keep filling per version or
  session (Codex and Claude Code sessions and runtimes, pnpm store, Playwright
  browsers, VS Code server, Trash, `/private/tmp`). Add machine-specific folders
  with `STORAGE_EXTRA_FOLDERS`.

Measuring folder sizes can take tens of seconds, so results are reused for
10 minutes; **다시 재기** measures again.

**공간 반환** also runs every day at `STORAGE_TRIM_TIME` (default `05:00`, after the
worktree cleanup), so space freed inside the VM by automatic cleanups reaches the
Mac. Scheduled and manual runs are both kept as history.

### 자동 작업 tab

`/maintenance?tab=automations` lists every automatic job in one place and refreshes
every minute. It only reads; nothing is run from here.

- **kscold-control jobs** — each worktree cleanup target and the daily trim, with
  the last run's result.
- **macOS launchd jobs** — agents and daemons whose label starts with one of
  `AUTOMATION_LAUNCHD_PREFIXES`: schedule, whether launchd has it loaded, the last
  exit code, and the last line of its stdout log (its change time stands in for
  the last run time). Jobs that run once at login are not reported as stopped after
  they finish. Names and descriptions come from `AUTOMATION_DESCRIPTIONS`.
- **Inside containers** — release directories listed in `AUTOMATION_RELEASE_DIRS`
  (count, size, last deployment), for deploy tools that prune old releases.

## Worktree Cleanup

Long-running agent work leaves many `git worktree` checkouts behind (each with its
own `node_modules` and build output). The **작업 폴더 정리** tab of the 저장공간 page
(`/maintenance?tab=worktrees`) removes the ones that can be recreated from the
remote, once a day.

| Setting       | Default                                  | Description                                          |
| ------------- | ---------------------------------------- | ---------------------------------------------------- |
| Root path     | —                                        | Directory whose direct children are linked worktrees |
| Keep recent   | `3`                                      | Most recently touched worktrees are always kept      |
| Keep unmerged | on                                       | Keep worktrees whose HEAD is not in a base branch    |
| Base branches | `origin/dev, origin/main, origin/master` | What counts as merged                                |
| Daily time    | `04:30`                                  | `HH:mm` Asia/Seoul                                   |

- A worktree is **always kept** when a process is running inside it, it has
  uncommitted changes, or it has commits that exist on no remote. Anything the
  scan cannot read is kept too.
- Removal uses `git worktree remove`; the main repository and the branch stay.
  Right before removing, the state is checked again. Ignored local files such as
  `.env` (not dependency or build directories) and a `manifest.json` with the
  restore command are written to
  `~/Desktop/server-logs/worktree-cleanup/<target>/<timestamp>/<worktree>/`.
- Each run records both the summed folder size and the free space the disk
  actually gained. They differ when worktrees share blocks — pnpm installs
  `node_modules` as APFS clones on macOS, so removing one clone frees little.
- **미리보기** shows what would be removed without touching anything. Viewing
  needs `system:read`; changing targets and running needs `system:write`. Changes
  and runs are written to the audit log under the `maintenance` domain.

---

## Two-factor login

Accounts with a role in `CONTROL_MFA_REQUIRED_ROLES` must enroll an OTP app
(TOTP, 6 digits, 30 seconds) before they can use anything. The first login after
the password shows a QR code and 10 one-time recovery codes. Later logins ask for
the 6-digit code or a recovery code. Other users can enroll from 내 계정 after
typing their password again, so a stolen access token alone cannot enroll
another app. Finishing there raises the current session to two-factor and signs
out the account's other sessions. Sessions opened with a password only are
refused for those roles, so the first deploy signs those accounts out once.
Leaving `CONTROL_MFA_REQUIRED_ROLES` empty requires no role and logs a warning
at boot.

Generate the key once with `openssl rand -base64 32`. Changing it makes stored
OTP secrets and recovery codes unreadable.

If an operator loses both the OTP app and the recovery codes, clear their
enrollment on the host. The script is not reachable over HTTP:

```bash
node --env-file=.env scripts/reset-user-mfa.mjs admin@example.com
```

It removes the OTP enrollment and recovery codes, signs out every session of
that account, and appends an `mfa.reset` entry to the backend audit log
(`apps/backend/data/audit-log.jsonl`). The next login goes back to enrollment.

A login challenge closes after 5 wrong codes and checks one code at a time
(a second request while one is checked gets 409). A wrong OTP or recovery code
is a login failure: login blocking counts it with wrong passwords, so 5 from
one IP ban that IP and 10 on one account lock it from that origin for 15
minutes. The password re-check before enrollment and the OTP check before new
recovery codes count the same way. The `MfaAttemptGuard` seam
(`apps/backend/src/auth/mfa/domain/policies/mfa-attempt-guard.policy.ts`) is bound to
`LoginGuardService`; `scripts/unlock-login.mjs` clears these failures too.

Giving an account a role in `CONTROL_MFA_REQUIRED_ROLES` signs out its sessions
after the role is saved. Terminal and chat sockets check the role in the
database, not the one in the token.

## Production Deployment

Topology container nodes use the actual Docker container name as their title;
friendly stack names remain as subtitles. Existing PM2 process lists are retained.
When PM2 is absent, Supervisor programs show status, PID and uptime. The integrated
blog socket (`/run/blog/supervisor.sock`) also supplies running service ports for
API (8080), web (3000), Agent (9090), MongoDB (27017) and Qdrant (6333).

```bash
# 1. Configure .env (DATABASE_URL, JWT_SECRET and CONTROL_MFA_ENCRYPTION_KEY are required)
cp .env.example .env

# 2. Verify, migrate, build, deploy, and attest the internal/external release revision
pnpm deploy:production
```

The deployment command refuses a dirty/non-`main`/unpushed tree, runs architecture
and runtime-contract checks, lint, backend/frontend tests, writes artifact hashes,
reloads PM2, and verifies both local and public `/api/health` revisions. The backend
serves an atomically published frontend release under `/` and all API routes under
`/api`; ordinary `pnpm build` output is never served directly in production.
A sample Nginx reverse-proxy config is at [`nginx/conf.d/app-stack.conf.example`](nginx/conf.d/app-stack.conf.example).

Managed Docker stacks are local-only. Set `CONTROL_COMPOSE_FILE` to an absolute
path, or create a private `docker-compose.local.yml`. Existing private
`docker-compose.yml` installations remain supported. None of these files belongs
in Git. Deployment health checks use your configured `FRONTEND_URL` and `PORT`.

SSL certificates can be issued and renewed directly from the **Nginx → SSL** panel.

---

## Contributing

Contributions are welcome — bug reports, feature requests, and pull requests.
Please read the **[Contributing guide](CONTRIBUTING.md)** before you start.

> **Language:** English is preferred for issues, pull requests, and commit messages so the project stays accessible to everyone, but **Korean is welcome too**.
> 이슈·PR·커밋 메시지는 **영어 작성을 권장**하지만 **한국어도 괜찮습니다**.

**Quick start:**

1. Open or pick an issue (look for [`good first issue`](https://github.com/kscold/kscold-control/labels/good%20first%20issue))
2. Create a branch: `git checkout -b feat/your-feature`
3. Commit using [Conventional Commits](https://www.conventionalcommits.org/) with a scope:

   ```
   feat(frontend): add feature
   fix(backend): fix bug
   refactor(infra): refactor
   chore(deps): update dependencies
   ```

4. Push and open a Pull Request against `main` — the PR template fills in automatically

`main` 대상 PR과 병합 결과는 GitHub Actions에서 자동으로 검사합니다.
PR 제출 전 `pnpm lint`, `pnpm -r typecheck`, `pnpm test:backend`, `pnpm test:frontend`, `pnpm build`를 로컬에서 실행하고 결과를 기록하세요.

휴대폰·태블릿·데스크톱 화면은 실제 계정 없이 예제 데이터로 검증합니다.
처음에는 `pnpm exec playwright install chromium`으로 브라우저를 설치하세요.

- `pnpm check:frontend-flows`: 화면 테스트와 예제 데이터의 타입 검사
- `pnpm test:frontend-flows`: `tests/e2e/preview/` 아래의 화면 테스트만 실행 (계정 연동 검사 제외)

운영 배포 스크립트의 테스트·검증 절차와 보안 경고는 유지합니다.

---

## Source Upload Policy

Folder uploads preserve `.env`, credential/key files, SVG/images, fonts, documents,
lockfiles, editor settings and other original bytes. Content is not rejected for
containing a private key. This private repository is not a secrets vault: users with
repository read access to the project (its owner and administrators) can download
these values. Do not grant repository access to untrusted users. Uploaded files
are not committed to this application's Git repository.

Only dependency/cache/build directories, VCS metadata and generated cache files
are automatically excluded. Files are no longer silently dropped at 1 MiB or
because of their media/binary extension. Server limits remain 50 MiB per file,
2 GiB and 100,000 files per upload; the UI reports a limit violation before sending
instead of removing those files. Unreadable/changed local files are explicitly
listed. Select the folder again to include assets omitted by older uploads.

For an authorized production check, `pnpm test:repository-live-smoke --with-source-assets`
creates and removes a separate synthetic project. It checks the browser upload,
retry/resume, archive byte equality, versioned `.env` reads and unauthenticated
download denial. It never uploads the application's real `.env` or local keys.

Project name repair (administrator maintenance, not an upload filter):

```sh
# Preview only. Never run against a different deployment's environment.
node --env-file=.env scripts/rename-repository-project.mjs old-name new-name
# Apply requires the kscold-control PM2 process to be stopped, then restarted
# immediately after maintenance. Do not stop Docker, databases or other apps.
node --env-file=.env scripts/rename-repository-project.mjs old-name new-name --apply
```

The repair preserves the project ID, contents, archives, staging, receipts and
resumable-session metadata. It writes a private recovery journal under
`~/.local/state/kscold-control/repository-renames` before applying any changes.

## License

[MIT](LICENSE)
