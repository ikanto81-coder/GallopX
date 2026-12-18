import { describe, it, expect, beforeEach } from 'vitest';
import { raceNumberOf, raceNumberLabel, horseNumberOf, horseNumberLabel, legSummaryLabel } from './race-numbers';
import {
  emptyFloating, loadFloating, saveFloating, addHorse, removeHorse, clearLeg, legsOf, countHorses,
  buildFloatingCoupon, sendFloatingToSimulator, sendFloatingToCollider, floatingColliderRace, FLOAT_KEY,
} from './floating-coupon';
import { takeTransfer } from './coupon-store';

describe('TUR 12 numaralar', () => {
  it('koşu numarası TJK adından okunur (TR/EN)', () => {
    expect(raceNumberOf({ name: '1. Koşu 14.00 — ŞARTLI 5/DHÖW' })).toBe(1);
    expect(raceNumberLabel({ name: '3. Koşu 15.00 — Maiden' }, 'tr')).toBe('3. Koşu');
    expect(raceNumberLabel({ name: '3. Koşu 15.00 — Maiden' }, 'en')).toBe('Race 3');
  });
  it('koşu numarası yoksa uydurulmaz', () => {
    expect(raceNumberOf({ name: 'Şanlıurfa 2. koşusu değil' })).toBeNull();
    expect(raceNumberOf({ name: 'Handikap 16' })).toBeNull();
    expect(raceNumberOf(null)).toBeNull();
    expect(raceNumberLabel({ name: '' }, 'tr')).toBeNull();
  });
  it('at numarası yalnızca programNo; yoksa sadece ad', () => {
    expect(horseNumberLabel({ name: 'TUNÇDAĞ', programNo: 3 })).toBe('3 - TUNÇDAĞ');
    expect(horseNumberLabel({ name: 'TUNÇDAĞ' })).toBe('TUNÇDAĞ');
    expect(horseNumberOf({ programNo: 0 })).toBeNull();
    // start (St) numarası at numarası olarak kullanılmaz
    expect(horseNumberLabel({ name: 'X', gateNumber: 5 } as any)).toBe('X');
  });
  it('özet: koşu + at numarası', () => {
    const r = { name: '2. Koşu 14.30' };
    expect(legSummaryLabel(r, [{ name: 'A', programNo: 4 }, { name: 'B' }], 'tr')).toBe('2. Koşu · 4 - A, B');
    expect(legSummaryLabel({ name: 'Bilinmeyen' }, [{ name: 'A', programNo: 4 }], 'tr')).toBe('4 - A');
  });
});

function memStore() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, m };
}

const races = [
  { id: 'r1', hippodromeId: 'h', datetime: '2026-12-18T11:00:00Z', name: '1. Koşu', horseIds: ['a1', 'a2', 'a3'] },
  { id: 'r2', hippodromeId: 'h', datetime: '2026-12-18T11:30:00Z', name: '2. Koşu', horseIds: ['b1', 'b2'] },
  { id: 'r3', hippodromeId: 'h', datetime: '2026-12-18T12:00:00Z', name: '3. Koşu', horseIds: ['c1'] },
  { id: 'x1', hippodromeId: 'other', datetime: '2026-12-18T12:00:00Z', name: '1. Koşu', horseIds: ['z1'] },
];

describe('TUR 12 seyyar kupon', () => {
  it('ayağa birden fazla at eklenir, tekrar eklenmez, silinir', () => {
    let st = emptyFloating();
    st = addHorse(st, 'h', races[0], { id: 'a1', name: 'A1', programNo: 1 }).state;
    const r2 = addHorse(st, 'h', races[0], { id: 'a2', name: 'A2', programNo: 2 });
    st = r2.state; expect(r2.result).toBe('added');
    const dup = addHorse(st, 'h', races[0], { id: 'a1', name: 'A1' });
    expect(dup.result).toBe('duplicate');
    expect(legsOf(st, 'h')[0].horses.map((h) => h.id)).toEqual(['a1', 'a2']);
    st = removeHorse(st, 'h', 'r1', 'a1');
    expect(legsOf(st, 'h')[0].horses.map((h) => h.id)).toEqual(['a2']);
    st = clearLeg(st, 'h', 'r1');
    expect(countHorses(st, 'h')).toBe(0);
  });
  it('başka koşunun atı o ayağa eklenmez; koşmayan at eklenmez', () => {
    const st = emptyFloating();
    expect(addHorse(st, 'h', races[1], { id: 'a1', name: 'A1' }).result).toBe('wrong_race');
    expect(addHorse(st, 'h', races[0], { id: 'a1', name: 'A1', scratched: true }).result).toBe('scratched');
    expect(countHorses(st)).toBe(0);
  });
  it('localStorage: kaydet, yeniden yükle (sayfa değişimi/yenileme) sonrası seçimler korunur; küçültme silmez', () => {
    const s = memStore();
    let st = emptyFloating();
    st = addHorse(st, 'h', races[0], { id: 'a1', name: 'A1', programNo: 1 }).state;
    st = addHorse(st, 'h', races[1], { id: 'b2', name: 'B2', programNo: 2 }).state;
    saveFloating({ ...st, minimized: true }, s);
    const again = loadFloating(s); // yeni sayfa yüklemesi
    expect(countHorses(again, 'h')).toBe(2);
    expect(again.minimized).toBe(true);
    expect(legsOf(again, 'h').find((l) => l.raceId === 'r2')!.horses[0]).toMatchObject({ id: 'b2', programNo: 2 });
    s.setItem(FLOAT_KEY, '{bozuk');
    expect(countHorses(loadFloating(s))).toBe(0);
  });
  it('simülatöre aktarım: ardışık ayaklar, doğru bahis türü, ilk koşu', () => {
    let st = emptyFloating();
    st = addHorse(st, 'h', races[0], { id: 'a1', name: 'A1' }).state;
    st = addHorse(st, 'h', races[0], { id: 'a3', name: 'A3' }).state;
    st = addHorse(st, 'h', races[1], { id: 'b1', name: 'B1' }).state;
    st = addHorse(st, 'h', races[2], { id: 'c1', name: 'C1' }).state;
    const c = buildFloatingCoupon(st, 'h', races)!;
    expect(c).toMatchObject({ betType: 'g3', raceIds: ['r1', 'r2', 'r3'], selections: [['a1', 'a3'], ['b1'], ['c1']], gaps: false });
    expect(floatingColliderRace(c)).toBeNull(); // çok koşu → çarpıştırıcıya aktarılmaz
  });
  it('2. koşudan başlayan seçim ilk ayak olarak 2. koşuyu kullanır; aradaki boş koşu boş ayak kalır', () => {
    let st = emptyFloating();
    st = addHorse(st, 'h', races[1], { id: 'b1', name: 'B1' }).state;
    expect(buildFloatingCoupon(st, 'h', races)).toMatchObject({ betType: 'ganyan', raceIds: ['r2'] });
    st = addHorse(st, 'h', races[2], { id: 'c1', name: 'C1' }).state;
    expect(buildFloatingCoupon(st, 'h', races)).toMatchObject({ betType: 'cifte', raceIds: ['r2', 'r3'] });
    let st2 = addHorse(emptyFloating(), 'h', races[0], { id: 'a1', name: 'A1' }).state;
    st2 = addHorse(st2, 'h', races[2], { id: 'c1', name: 'C1' }).state;
    expect(buildFloatingCoupon(st2, 'h', races)).toMatchObject({ raceIds: ['r1', 'r2', 'r3'], selections: [['a1'], [], ['c1']], gaps: true });
  });
  it('tek koşu seçimi çarpıştırıcıya aktarılabilir', () => {
    const st = addHorse(emptyFloating(), 'h', races[0], { id: 'a2', name: 'A2' }).state;
    expect(floatingColliderRace(buildFloatingCoupon(st, 'h', races))).toBe('r1');
  });
});

describe('TUR 12 aktarım köprüsü (tarayıcı depoları taklit)', () => {
  beforeEach(() => {
    const mk = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }; };
    (globalThis as any).localStorage = mk();
    (globalThis as any).sessionStorage = mk();
    (globalThis as any).window = { dispatchEvent: () => true };
    (globalThis as any).CustomEvent = class { constructor(public type: string, public init?: any) {} };
  });
  it('Gönder: simülatör bekleyen aktarımı alır ve seçimler aynıdır (otomatik simülasyon yok)', () => {
    let st = addHorse(emptyFloating(), 'h', races[1], { id: 'b1', name: 'B1' }).state;
    st = addHorse(st, 'h', races[2], { id: 'c1', name: 'C1' }).state;
    sendFloatingToSimulator(buildFloatingCoupon(st, 'h', races)!);
    const got = takeTransfer('r2');
    expect(got).toMatchObject({ betType: 'cifte', raceIds: ['r2', 'r3'], selections: [['b1'], ['c1']], auto: false, from: 'floating' });
  });
  it('Sanalda Yarıştır: tek koşu çarpıştırıcıya yazılır', () => {
    const st = addHorse(emptyFloating(), 'h', races[0], { id: 'a2', name: 'A2' }).state;
    expect(sendFloatingToCollider(buildFloatingCoupon(st, 'h', races)!)).toBe(true);
    expect(sessionStorage.getItem('gx_watch')).toBe('r1');
  });
});
