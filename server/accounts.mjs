import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import path from 'node:path';

const hash = value => createHash('sha256').update(value).digest('hex');
export function secretMatches(provided, expected) {
  if (typeof provided !== 'string' || typeof expected !== 'string' || !expected) return false;
  const a = Buffer.from(provided); const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
export class Accounts {
  constructor(directory) {
    this.file = path.join(directory, 'accounts.json');
    this.data = existsSync(this.file) ? JSON.parse(readFileSync(this.file, 'utf8')) : { invites: {}, sessions: {} };
  }
  save() {
    writeFileSync(`${this.file}.tmp`, JSON.stringify(this.data), { mode: 0o600 });
    renameSync(`${this.file}.tmp`, this.file);
  }
  invite(username, now = Date.now()) {
    // Reissuing revokes outstanding invites, not an already claimed session.
    for (const [id, item] of Object.entries(this.data.invites)) if (item.username === username || item.expiresAt <= now) delete this.data.invites[id];
    const code = randomBytes(24).toString('base64url');
    const expiresAt = now + 7 * 86400000;
    this.data.invites[hash(code)] = { username, expiresAt }; this.save();
    return { code, username, expiresAt };
  }
  claim(code, now = Date.now()) {
    const key = hash(typeof code === 'string' ? code : '');
    const invite = Object.hasOwn(this.data.invites, key) ? this.data.invites[key] : null;
    if (!invite || invite.expiresAt <= now) throw Object.assign(new Error('This creator access code is invalid, expired, or already used.'), { status: 401 });
    delete this.data.invites[key];
    const token = randomBytes(32).toString('base64url');
    const session = { username: invite.username, expiresAt: now + 30 * 86400000 };
    this.data.sessions[hash(token)] = session; this.save();
    return { ...session, token };
  }
  session(token, now = Date.now()) {
    if (typeof token !== 'string' || token.length > 100) return null;
    const key = hash(token);
    const session = Object.hasOwn(this.data.sessions, key) ? this.data.sessions[key] : null;
    return session?.expiresAt > now ? session : null;
  }
  logout(token) { delete this.data.sessions[hash(token || '')]; this.save(); }
  revoke(username) {
    for (const table of [this.data.sessions, this.data.invites]) for (const [key, entry] of Object.entries(table)) if (entry.username === username) delete table[key];
    this.save();
  }
}
