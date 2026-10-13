/**
 * Realistic galloping horse + jockey (sprites after Muybridge 1878, public domain; see public/sprites/horse/LICENSE-NOTES.md).
 * 8-frame sheet, CSS steps(8) background animation (no per-frame JS). Silks tinted per runner once via canvas and cached as a data URL.
 * Faces RIGHT = direction of travel. Readable number badge drawn in DOM (sprite saddlecloth is too small).
 */
import { useEffect, useState } from 'react';
export const COATS = ['doru', 'kir', 'yagiz', 'al'] as const;
export type Coat = typeof COATS[number];
export const coatFor = (id: string) => { let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) | 0; return COATS[Math.abs(h) % 4]; };
const BASE = '/sprites/horse/';
const imgs = new Map<string, Promise<HTMLImageElement>>();
const load = (n: string) => { if (!imgs.has(n)) imgs.set(n, new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = `${BASE}${n}.webp`; })); return imgs.get(n)!; };
const tinted = new Map<string, Promise<string>>();
function silkSheet(hex: string): Promise<string> {
  if (!tinted.has(hex)) tinted.set(hex, load('silks').then((s) => {
    const c = document.createElement('canvas'); c.width = s.width; c.height = s.height; const x = c.getContext('2d')!;
    x.drawImage(s, 0, 0); x.globalCompositeOperation = 'multiply'; x.fillStyle = hex; x.fillRect(0, 0, c.width, c.height);
    x.globalCompositeOperation = 'destination-in'; x.drawImage(s, 0, 0); return c.toDataURL('image/png');
  }).catch(() => ''));
  return tinted.get(hex)!;
}
export const REAL_HORSE_CSS = `
@keyframes gxSheet{from{background-position-x:0}to{background-position-x:calc(var(--gx-w) * -8)}}
.gx-real{position:relative;flex:none}
.gx-real>i{position:absolute;inset:0;background-repeat:no-repeat;background-size:calc(var(--gx-w) * 8) 100%;image-rendering:auto}
.gx-real.gx-run>i{animation:gxSheet var(--gx-dur,.667s) steps(8) infinite;will-change:background-position}
.gx-real>b{position:absolute;left:47%;top:31%;transform:translate(-50%,-50%);min-width:1.45em;height:1.45em;padding:0 .2em;border-radius:9999px;background:#fff;color:#111;font:900 var(--gx-fs,10px)/1.45em ui-sans-serif,system-ui;text-align:center;box-shadow:0 0 0 1.5px var(--gx-silk),0 1px 2px rgba(0,0,0,.4)}
@media (prefers-reduced-motion:reduce){.gx-real.gx-run>i{animation:none}}
`;
export function RealHorse({ id, silk, number, running, size = 64, dur }: { id: string; silk: string; number: number; running: boolean; size?: number; dur?: number }) {
  const coat = coatFor(id); const w = Math.round(size * 1.6), h = Math.round(w * 100 / 160);
  const [silkUrl, setSilkUrl] = useState('');
  useEffect(() => { let on = true; silkSheet(silk).then((u) => on && setSilkUrl(u)); return () => { on = false; }; }, [silk]);
  const delay = -((Math.abs(id.split('').reduce((a, c) => a * 7 + c.charCodeAt(0), 3)) % 8) / 8) * (dur ?? 0.667);
  const st = { '--gx-w': `${w}px`, '--gx-dur': `${dur ?? 0.667}s`, '--gx-silk': silk, '--gx-fs': `${Math.max(8, Math.round(size / 6))}px`, width: w, height: h } as any;
  const layer = (url: string) => ({ backgroundImage: `url(${url})`, animationDelay: `${delay}s` });
  return (
    <div className={`gx-real ${running ? 'gx-run' : ''}`} style={st} data-testid="real-horse" data-coat={coat} aria-label={`${number} numara`}>
      <i style={layer(`${BASE}${coat}.webp`)} />
      {silkUrl && <i style={layer(silkUrl)} />}
      <b>{number}</b>
    </div>
  );
}
