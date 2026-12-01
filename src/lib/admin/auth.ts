import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

/**
 * Admin login: one shared password in the Vercel variable ADMIN_PASSWORD.
 * After login the browser keeps a signed cookie for 14 days. Changing the
 * password logs everyone out.
 */
const COOKIE = 'dj_admin';
const DAYS = 14;

const password = () => process.env.ADMIN_PASSWORD?.trim() ?? '';
export const adminConfigured = () => password().length >= 8;

function sign(value: string): string {
  return createHmac('sha256', `dj-admin|${password()}`).update(value).digest('base64url');
}

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function checkPassword(attempt: string): boolean {
  return adminConfigured() && safeEqual(sign(attempt), sign(password()));
}

export async function startSession(): Promise<void> {
  const exp = String(Date.now() + DAYS * 86_400_000);
  (await cookies()).set(COOKIE, `${exp}.${sign(exp)}`, {
    httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: DAYS * 86_400,
  });
}

export async function endSession(): Promise<void> {
  (await cookies()).delete(COOKIE);
}

export async function isAdmin(): Promise<boolean> {
  if (!adminConfigured()) return false;
  const v = (await cookies()).get(COOKIE)?.value ?? '';
  const [exp, sig] = v.split('.');
  return !!exp && !!sig && Number(exp) > Date.now() && safeEqual(sig, sign(exp));
}

/** Use at the top of every admin page and action. */
export async function requireAdmin(): Promise<void> {
  if (!(await isAdmin())) redirect('/admin/login');
}
