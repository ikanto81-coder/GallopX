/**
 * Horse + jockey in the style of the GallopX logo (cyan→blue→indigo gradient silhouette, faces RIGHT = direction of travel).
 * Gallop: 4 legs + body bob animated with CSS transforms only (GPU-friendly, no per-frame layout). Silk colour + number per runner.
 */
const SILK: Record<string, string> = {
  'bg-red-500': '#EF4444', 'bg-blue-500': '#3B82F6', 'bg-green-500': '#22C55E', 'bg-yellow-500': '#EAB308', 'bg-purple-500': '#A855F7', 'bg-pink-500': '#EC4899',
  'bg-indigo-500': '#6366F1', 'bg-teal-500': '#14B8A6', 'bg-orange-500': '#F97316', 'bg-cyan-500': '#06B6D4', 'bg-emerald-500': '#10B981', 'bg-fuchsia-500': '#D946EF',
};
export const silkHex = (cls: string) => SILK[cls.split(' ')[0]] || '#F59E0B';

export const GALLOP_CSS = `
@keyframes gxBob{0%,100%{transform:translateY(0)}50%{transform:translateY(-3px)}}
@keyframes gxLegF{0%{transform:rotate(28deg)}50%{transform:rotate(-34deg)}100%{transform:rotate(28deg)}}
@keyframes gxLegH{0%{transform:rotate(-30deg)}50%{transform:rotate(26deg)}100%{transform:rotate(-30deg)}}
@keyframes gxTail{0%,100%{transform:rotate(0)}50%{transform:rotate(-10deg)}}
.gx-horse .gx-leg,.gx-horse .gx-body,.gx-horse .gx-tail{transform-box:view-box;will-change:transform}
.gx-horse.gx-run .gx-body{animation:gxBob var(--gx-dur,.42s) ease-in-out infinite}
.gx-horse.gx-run .gx-lf{transform-origin:76px 46px;animation:gxLegF var(--gx-dur,.42s) linear infinite}
.gx-horse.gx-run .gx-lf2{transform-origin:72px 46px;animation:gxLegF var(--gx-dur,.42s) linear infinite;animation-delay:calc(var(--gx-dur,.42s) * -.15)}
.gx-horse.gx-run .gx-lh{transform-origin:38px 44px;animation:gxLegH var(--gx-dur,.42s) linear infinite;animation-delay:calc(var(--gx-dur,.42s) * -.5)}
.gx-horse.gx-run .gx-lh2{transform-origin:34px 44px;animation:gxLegH var(--gx-dur,.42s) linear infinite;animation-delay:calc(var(--gx-dur,.42s) * -.65)}
.gx-horse.gx-run .gx-tail{transform-origin:28px 34px;animation:gxTail var(--gx-dur,.42s) ease-in-out infinite}
@media (prefers-reduced-motion:reduce){.gx-horse.gx-run *{animation:none!important}}
`;

export function GallopHorse({ silk, number, running, size = 64, delay = 0, uid }: { silk: string; number: number; running: boolean; size?: number; delay?: number; uid: string }) {
  const g = `gxg-${uid}`, d = `gxd-${uid}`;
  const leg = (cls: string, x: number, y: number, len: number, fill: string) => (
    <g className={`gx-leg ${cls}`}>
      <path d={`M${x - 3} ${y} L${x + 3} ${y} L${x + 2} ${y + len * 0.55} L${x + 3.5} ${y + len} L${x - 1.5} ${y + len} L${x - 1} ${y + len * 0.55} Z`} fill={fill} />
      <rect x={x - 2} y={y + len - 1} width={6} height={2.6} rx={1} fill="#0F172A" opacity={0.85} />
    </g>
  );
  return (
    <svg className={`gx-horse ${running ? 'gx-run' : ''}`} style={{ ['--gx-dur' as any]: '0.42s', animationDelay: `${delay}s` }} width={size} height={size * 0.75} viewBox="0 0 120 90" aria-hidden="true" data-testid="gallop-horse">
      <defs>
        <linearGradient id={g} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#22D3EE" /><stop offset=".55" stopColor="#3B82F6" /><stop offset="1" stopColor="#6366F1" /></linearGradient>
        <linearGradient id={d} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2563EB" /><stop offset="1" stopColor="#1E3A8A" /></linearGradient>
      </defs>
      <ellipse cx="58" cy="86" rx="34" ry="3" fill="#000" opacity=".25" />
      {/* far legs (darker) */}
      {leg('gx-lf2', 72, 46, 34, `url(#${d})`)}
      {leg('gx-lh2', 34, 44, 34, `url(#${d})`)}
      <g className="gx-body">
        <path className="gx-tail" d="M30 32 C18 30 10 38 4 50 C12 46 18 44 24 44 C20 50 18 56 18 60 C24 52 28 46 32 40 Z" fill={`url(#${d})`} />
        {/* body + neck + head (faces right) */}
        <path d="M28 36 C30 26 44 24 58 26 C66 27 72 26 78 22 C82 16 86 10 92 8 C96 6 100 7 104 10 L114 18 C116 20 115 23 112 23 L104 22 C100 24 98 28 96 34 C94 42 90 48 82 50 C70 54 50 54 40 50 C32 47 27 43 28 36 Z" fill={`url(#${g})`} />
        <path d="M86 12 C90 6 94 5 97 6 L95 10 C92 10 89 12 86 14 Z" fill="#1E3A8A" />
        <circle cx="105" cy="13" r="1.4" fill="#0F172A" />
        <path d="M104 16 L113 20" stroke="#0F172A" strokeWidth=".8" opacity=".6" />
        {/* saddle cloth with number */}
        <rect x="48" y="27" width="16" height="13" rx="2" fill="#F8FAFC" stroke={silk} strokeWidth="1.4" />
        <text x="56" y="37" textAnchor="middle" fontSize="9" fontWeight="900" fill="#0F172A" fontFamily="Inter,system-ui,sans-serif">{number}</text>
        {/* jockey (crouched, silk colour) */}
        <path d="M54 26 C52 18 56 12 64 10 C70 9 74 12 74 16 C70 18 66 20 62 26 Z" fill={silk} stroke="#0F172A" strokeOpacity=".25" strokeWidth=".6" />
        <path d="M62 24 L56 30 L60 31 L66 24 Z" fill="#E2E8F0" />
        <path d="M70 14 L82 18 L81 20 L69 17 Z" fill={silk} />
        <circle cx="76" cy="9" r="4.6" fill={silk} stroke="#0F172A" strokeOpacity=".35" strokeWidth=".6" />
        <path d="M74 6 C77 4 80 5 81 8 L76 9 Z" fill="#0F172A" opacity=".55" />
        <path d="M82 19 L98 14" stroke="#0F172A" strokeWidth=".6" opacity=".5" />
      </g>
      {/* near legs */}
      {leg('gx-lf', 76, 46, 34, `url(#${g})`)}
      {leg('gx-lh', 38, 44, 34, `url(#${g})`)}
    </svg>
  );
}
