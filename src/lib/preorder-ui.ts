/** Ücretli paket tıklaması: satış kapalıyken ön kayıt modalı + (giriş yoksa) Google girişi. Kayıt yazmaz. */
export type PaidClickAction =
  | { kind: 'free' }
  | { kind: 'preorder'; openGoogle: boolean }
  | { kind: 'checkout' };

export function paidPlanClickAction(plan: string, salesOpen: boolean, signedIn: boolean): PaidClickAction {
  if (plan === 'free') return { kind: 'free' };
  if (salesOpen !== true) return { kind: 'preorder', openGoogle: !signedIn };
  return { kind: 'checkout' };
}
