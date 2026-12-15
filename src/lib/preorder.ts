/**
 * Pre-registration ("Ön kayıt") mode. Sales are closed unless SALES_ENABLED=true|1.
 * Entries are stored as JSON on the data volume (idempotent per uid).
 */
import fs from 'fs';
import path from 'path';

export const PREORDER_PLANS = ['standard', 'standard_annual', 'premium', 'premium_annual', 'lifetime'] as const;

export function salesEnabled(env: Record<string, string | undefined> = process.env): boolean {
  const v = String(env.SALES_ENABLED ?? '').trim().toLowerCase();
  return v === 'true' || v === '1';
}

export interface PreorderEntry {
  uid: string;
  email: string;
  name: string;
  plan: string;
  createdAt: string;
  updatedAt: string;
}

export function preorderFile(env: Record<string, string | undefined> = process.env): string {
  if (env.PREORDER_FILE) return env.PREORDER_FILE;
  if (env.AGF_SNAPSHOT_DIR) return path.join(path.dirname(env.AGF_SNAPSHOT_DIR), 'preorders.json');
  if (fs.existsSync('/data')) return '/data/preorders.json';
  return path.join(process.cwd(), '.data', 'preorders.json');
}

function clean(s: unknown, max: number): string {
  return String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, max);
}

export function normalizePlan(p: unknown): string {
  const s = String(p ?? '').trim();
  return (PREORDER_PLANS as readonly string[]).includes(s) ? s : 'unspecified';
}

export class PreorderStore {
  constructor(private file: string) {}

  list(): PreorderEntry[] {
    try {
      const raw = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      return Array.isArray(raw) ? raw : [];
    } catch {
      return [];
    }
  }

  private save(list: PreorderEntry[]) {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(list, null, 1), { mode: 0o600 });
    fs.renameSync(tmp, this.file);
  }

  /** Idempotent: one entry per uid; re-registering updates name/plan, keeps createdAt. */
  register(input: { uid: string; email?: string | null; name?: unknown; plan?: unknown }, now = new Date()) {
    const uid = clean(input.uid, 128);
    if (!uid) throw new Error('uid_required');
    const list = this.list();
    const ts = now.toISOString();
    const email = clean(input.email, 200).toLowerCase();
    const name = clean(input.name, 120);
    const plan = normalizePlan(input.plan);
    const existing = list.find((e) => e.uid === uid);
    if (existing) {
      existing.email = email || existing.email;
      existing.name = name || existing.name;
      if (plan !== 'unspecified') existing.plan = plan;
      existing.updatedAt = ts;
      this.save(list);
      return { entry: existing, created: false };
    }
    const entry: PreorderEntry = { uid, email, name, plan, createdAt: ts, updatedAt: ts };
    list.push(entry);
    this.save(list);
    return { entry, created: true };
  }

  find(uid: string) {
    return this.list().find((e) => e.uid === uid) || null;
  }
}
