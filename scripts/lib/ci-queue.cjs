const { randomUUID } = require('node:crypto');
const { mkdirSync } = require('node:fs');
const { homedir } = require('node:os');
const { join } = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const CONTACT_TIMEOUT = 120_000;
const HISTORY_LIMIT = 40;

function alive(pid) {
  if (!pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code !== 'ESRCH';
  }
}

function timestamp(ms) {
  return ms === null ? null : new Date(ms).toISOString();
}

function describe(row, now) {
  const lostContact = row.status === 'running' && row.seen < now - CONTACT_TIMEOUT;
  return {
    id: row.id,
    kind: row.kind,
    service: row.service,
    status: row.status,
    queuedAt: timestamp(row.queued),
    startedAt: timestamp(row.started),
    finishedAt: timestamp(row.finished),
    exitCode: row.code,
    lostContact,
    canResolve: lostContact && !alive(row.owner) && !alive(row.child),
  };
}

function openQueue(home = homedir(), clock = Date.now) {
  const dir = join(home, '.local', 'state', 'kscold-control', 'ci-queue');
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(join(dir, 'queue.sqlite'));
  try {
    db.exec(`
      PRAGMA busy_timeout = 5000;
      CREATE TABLE IF NOT EXISTS queue_settings (
        id INTEGER PRIMARY KEY CHECK (id = 1), paused INTEGER NOT NULL
      );
      INSERT OR IGNORE INTO queue_settings VALUES (1, 0);
      CREATE TABLE IF NOT EXISTS jobs (
        id TEXT NOT NULL UNIQUE, service TEXT NOT NULL, kind TEXT NOT NULL,
        status TEXT NOT NULL, owner INTEGER NOT NULL, child INTEGER,
        queued INTEGER NOT NULL, seen INTEGER NOT NULL, started INTEGER,
        finished INTEGER, code INTEGER
      );
      CREATE UNIQUE INDEX IF NOT EXISTS one_running_job ON jobs(status) WHERE status = 'running';
    `);
  } catch (error) {
    db.close();
    throw error;
  }

  const run = (sql, ...args) => db.prepare(sql).run(...args).changes;
  const one = (sql, ...args) => db.prepare(sql).get(...args);

  function transaction(action) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const now = clock();
      // 실행 중인 자식은 부모보다 오래 살 수 있으므로 대기만 자동 만료한다.
      run("UPDATE jobs SET status = 'interrupted', finished = ? WHERE status = 'waiting' AND seen < ?", now, now - CONTACT_TIMEOUT);
      run(`DELETE FROM jobs WHERE rowid IN (
        SELECT rowid FROM jobs WHERE finished IS NOT NULL
        ORDER BY finished DESC, rowid DESC LIMIT -1 OFFSET ?
      )`, HISTORY_LIMIT);
      const result = action(now);
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  function snapshot() {
    return transaction((now) => {
      const job = one("SELECT * FROM jobs WHERE status = 'running'");
      const list = (sql) => db.prepare(sql).all().map(row => describe(row, now));
      return {
        paused: Boolean(one('SELECT paused FROM queue_settings').paused),
        running: job ? describe(job, now) : null,
        // 화면에서 몇 번째 차례인지 바로 보이도록 1부터 매긴다.
        waiting: list("SELECT * FROM jobs WHERE status = 'waiting' ORDER BY rowid")
          .map((job, index) => ({ ...job, position: index + 1 })),
        history: list('SELECT * FROM jobs WHERE finished IS NOT NULL ORDER BY finished DESC, rowid DESC'),
      };
    });
  }

  function enqueue(service, kind) {
    if (!/^[\p{L}\p{N}][\p{L}\p{N}_.-]{0,63}$/u.test(service) || !['ci', 'cd'].includes(kind)) {
      throw new Error('서비스명 또는 작업 종류가 올바르지 않습니다.');
    }
    return transaction((now) => {
      if (one("SELECT COUNT(*) AS n FROM jobs WHERE status = 'waiting'").n >= 100) {
        throw new Error('대기열이 가득 찼습니다.');
      }
      const id = randomUUID();
      run(`INSERT INTO jobs(id,service,kind,status,owner,queued,seen)
        VALUES (?,?,?,'waiting',?,?,?)`, id, service, kind, process.pid, now, now);
      return id;
    });
  }

  function claim(id) {
    return transaction((now) => {
      const started = run(`UPDATE jobs SET status = 'running', started = ?, seen = ?
        WHERE id = ? AND owner = ? AND status = 'waiting'
          AND rowid = (SELECT MIN(rowid) FROM jobs WHERE status = 'waiting')
          AND NOT EXISTS (SELECT 1 FROM jobs WHERE status = 'running')
          AND (SELECT paused FROM queue_settings) = 0`, now, now, id, process.pid);
      if (started) return 'running';
      run("UPDATE jobs SET seen = ? WHERE id = ? AND owner = ? AND status = 'waiting' AND seen < ?",
        now, id, process.pid, now - 10_000);
      return one('SELECT status FROM jobs WHERE id = ? AND owner = ?', id, process.pid)?.status ?? 'interrupted';
    });
  }

  function heartbeat(id, child = null) {
    return run(`UPDATE jobs SET seen = ?, child = COALESCE(?, child)
      WHERE id = ? AND owner = ? AND status = 'running'`, clock(), child, id, process.pid) === 1;
  }

  function finish(id, code) {
    const status = code === null ? 'interrupted' : code === 0 ? 'succeeded' : 'failed';
    return run(`UPDATE jobs SET status = ?, finished = ?, code = ?
      WHERE id = ? AND owner = ? AND status = 'running'`, status, clock(), code, id, process.pid) === 1;
  }

  function resolve(id) {
    return transaction((now) => {
      const job = one("SELECT * FROM jobs WHERE id = ? AND status = 'running'", id);
      if (!job || !describe(job, now).canResolve) return false;
      return run("UPDATE jobs SET status = 'interrupted', finished = ? WHERE id = ?", now, id) === 1;
    });
  }

  return {
    enqueue, claim, finish, heartbeat, resolve, snapshot,
    cancel: id => run("UPDATE jobs SET status = 'cancelled', finished = ? WHERE id = ? AND status = 'waiting'", clock(), id) === 1,
    setPaused: paused => run('UPDATE queue_settings SET paused = ?', paused ? 1 : 0),
    close: () => db.close(),
  };
}

module.exports = { openQueue, alive };
