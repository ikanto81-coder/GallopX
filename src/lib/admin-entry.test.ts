import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { adminSignInEntry } from './admin-entry';

describe('admin sign-in entry', () => {
  it('enters the app but never auto-opens the admin panel', () => {
    expect(adminSignInEntry().openAdminPanel).toBe(false);
    expect(adminSignInEntry().enterApp).toBe(true);
  });
  it('App.tsx only opens the admin panel from a user action', () => {
    const src = fs.readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
    // the only setShowAdminDashboard(true) left is the sidebar click handler (onOpenAdmin)
    const opens = src.match(/setShowAdminDashboard\(true\)/g) || [];
    expect(opens.length).toBe(1);
    expect(src).toMatch(/onOpenAdmin=\{\(\) => setShowAdminDashboard\(true\)\}/);
    expect(src).not.toMatch(/localStorage[^\n]*admin[^\n]*(open|panel)/i);
  });
});
