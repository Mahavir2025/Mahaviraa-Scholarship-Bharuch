import { DatabaseSync } from 'node:sqlite';

export function openAcceptanceStore(path, now = Date.now) {
  const db = new DatabaseSync(path);
  db.exec(
    'PRAGMA busy_timeout = 3000; ' +
    'PRAGMA secure_delete = ON; ' +
    'CREATE TABLE IF NOT EXISTS entries (key TEXT PRIMARY KEY, value TEXT NOT NULL, expires INTEGER NOT NULL); ' +
    'CREATE INDEX IF NOT EXISTS entries_expiry ON entries (expires);'
  );

  const read = db.prepare('SELECT value, expires FROM entries WHERE key = ? AND expires > ?');
  const write = db.prepare(
    'INSERT INTO entries (key, value, expires) VALUES (?, ?, ?) ' +
    'ON CONFLICT (key) DO UPDATE SET value = excluded.value, expires = excluded.expires'
  );
  const remove = db.prepare('DELETE FROM entries WHERE key = ?');
  const prune = db.prepare('DELETE FROM entries WHERE expires <= ?');

  function change(update) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const time = now();
      prune.run(time);
      const result = update(time);
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  return {
    close: () => db.close(),
    async get(key) {
      const row = read.get('state:' + key, now());
      return row ? JSON.parse(row.value) : null;
    },
    async compareAndSet(key, revision, state) {
      const entry = 'state:' + key;
      return change(time => {
        const row = read.get(entry, time);
        if ((row ? JSON.parse(row.value).revision : null) !== revision) return false;
        if (state && state.expiresAt <= time) return false;
        if (state) write.run(entry, JSON.stringify(state), state.expiresAt);
        else remove.run(entry);
        return true;
      });
    },
    async consume(key, limit, windowSeconds) {
      const entry = 'rate:' + key;
      return change(time => {
        const row = read.get(entry, time);
        const count = row ? Number(row.value) : 0;
        if (count >= limit) return Math.ceil((row.expires - time) / 1000);
        write.run(entry, String(count + 1), row?.expires ?? time + windowSeconds * 1000);
        return 0;
      });
    },
    async claim(key, ttlSeconds) {
      const entry = 'claim:' + key;
      return change(time => {
        if (read.get(entry, time)) return false;
        write.run(entry, '', time + ttlSeconds * 1000);
        return true;
      });
    },
  };
}
