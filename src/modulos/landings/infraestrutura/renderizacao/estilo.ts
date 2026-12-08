import { CORES_SUGERIDAS } from '../../dominio/catalogo-visual';
import { corCanonica, ehCorHex } from '../../dominio/cor-hex.valor';

// CSS de `/estilo.css` (RF26, RF27): gerado só de enums e da cor `#RRGGBB` validada; nada do
// cliente entra como CSS livre. Mesma origem da página (`style-src 'self'`). Baseado no
// protótipo (`../wabazsms-docs/prototipo/`).

const BASE = `*,*::before,*::after{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif}
.lp{--bg:#ffffff;--bg2:#f6f7f9;--fg:#14161a;--mut:#5b616b;--line:#e6e8ec}
.lp-s-suave{--bg:#fbfaf7;--bg2:#f1efe9;--line:#e5e1d7}
.lp-s-escuro{--bg:#0e1013;--bg2:#151920;--fg:#f3f4f6;--mut:#9aa1ab;--line:#262b33}
a{color:inherit;text-decoration:none}
h1,h2,h3{margin:0;line-height:1.15}
h2{font-size:32px;letter-spacing:-.02em}
p{margin:0 0 12px}
img{max-width:100%}
.lp-previa{background:#fff4d6;color:#5c4400;text-align:center;font-size:13px;padding:6px 12px}
.lp-in{max-width:1040px;margin:0 auto;padding:0 40px}
.lp-h{position:sticky;top:0;z-index:5;background:var(--bg);border-bottom:1px solid var(--line)}
.lp-h-in{display:flex;align-items:center;gap:28px;padding-top:14px;padding-bottom:14px}
.lp-logo{display:inline-flex;align-items:center;gap:10px;font-size:16px}
.lp-logo img{height:30px;width:auto;max-width:120px;object-fit:contain}
.lp-mono{display:grid;place-items:center;width:30px;height:30px;border-radius:8px;background:var(--a);color:#fff;font-size:12px;font-weight:700}
.lp-nav{display:flex;gap:22px;margin-left:auto;font-size:14px;color:var(--mut)}
.lp-nav a:hover{color:var(--fg)}
.lp-btn{display:inline-flex;align-items:center;gap:8px;padding:10px 18px;border-radius:8px;border:1px solid var(--a);background:var(--a);color:#fff;font-size:14px;font-weight:600}
.lp-btn.lp-ghost{background:transparent;border-color:var(--line);color:var(--fg)}
.lp-cta-h{padding:8px 14px}
.lp-eyebrow{display:inline-block;margin-bottom:10px;font-size:12px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:var(--a)}
.lp-hero{padding:72px 0 64px}
.lp-hero-grid{display:grid;grid-template-columns:1.1fr .9fr;gap:48px;align-items:center}
.lp-hero h1{font-size:46px;font-weight:700;letter-spacing:-.03em;line-height:1.08}
.lp-lead{margin-top:16px;max-width:520px;font-size:18px;color:var(--mut)}
.lp-actions{display:flex;flex-wrap:wrap;gap:10px;margin-top:28px}
.lp-visual img,.lp-art{display:block;width:100%;aspect-ratio:4/3.2;object-fit:cover;border-radius:16px}
.lp-art{display:grid;place-items:center;border:1px solid var(--line);background:linear-gradient(135deg,color-mix(in srgb,var(--a) 16%,var(--bg)),color-mix(in srgb,var(--a) 5%,var(--bg2)))}
.lp-art span{font-size:64px;font-weight:700;letter-spacing:-.04em;color:var(--a)}
.lp-sec{padding:72px 0}
.lp-alt{background:var(--bg2)}
.lp-two{display:grid;grid-template-columns:.8fr 1.2fr;gap:48px;align-items:start}
.lp-prose p{font-size:16px;color:var(--mut);margin-bottom:14px}
.lp-doc{max-width:760px}
.lp-doc h1{font-size:36px;margin-bottom:24px}
.lp-gallery{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin-top:40px}
.lp-gallery img{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:12px}
.lp-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px;margin-top:32px}
.lp-card{background:var(--bg);border:1px solid var(--line);border-radius:12px;padding:22px}
.lp-card h3{margin:10px 0 6px;font-size:17px}
.lp-card p{font-size:14.5px;color:var(--mut)}
.lp-num{font:700 12px ui-monospace,Menlo,monospace;color:var(--a)}
.lp-facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));margin-top:28px;border:1px solid var(--line);border-radius:12px;overflow:hidden}
.lp-facts>div{padding:18px 20px;border-right:1px solid var(--line);border-bottom:1px solid var(--line);margin:0 -1px -1px 0}
.lp-facts small,.lp-contacts small,.lp-stats small{display:block;font-size:12px;color:var(--mut)}
.lp-facts b,.lp-contacts b,.lp-stats b{display:block;margin-top:2px;font-size:15px;font-weight:600;word-break:break-word}
.lp-contacts{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:16px;margin-top:28px}
.lp-contacts>div{background:var(--bg);border:1px solid var(--line);border-radius:12px;padding:18px}
.lp-contacts a{color:var(--a)}
.lp-addr{margin-top:14px;font-size:16px;color:var(--mut)}
.lp-foot{background:var(--bg2);border-top:1px solid var(--line);padding:48px 0 28px}
.lp-foot-top{display:flex;flex-wrap:wrap;justify-content:space-between;gap:40px}
.lp-foot-top p{max-width:340px;margin-top:12px;font-size:14px;color:var(--mut)}
.lp-foot-links{display:flex;flex-direction:column;gap:8px;font-size:14px;color:var(--mut)}
.lp-foot-links a:hover{color:var(--fg);text-decoration:underline}
.lp-legal{margin-top:36px;padding-top:28px;border-top:1px solid var(--line)}
.lp-legal p{font-size:13px;color:var(--mut)}
.lp-copy{margin-top:28px;font-size:12.5px;color:var(--mut)}
.lp-stats{display:none}`;

const MODERNO = `.lp-moderno .lp-hero{background:var(--a);color:#fff;padding-bottom:0}
.lp-moderno .lp-hero .lp-eyebrow{color:rgba(255,255,255,.75)}
.lp-moderno .lp-lead{color:rgba(255,255,255,.85)}
.lp-moderno .lp-hero .lp-btn{background:#fff;border-color:#fff;color:#111}
.lp-moderno .lp-hero .lp-btn.lp-ghost{background:transparent;border-color:rgba(255,255,255,.45);color:#fff}
.lp-moderno .lp-stats{display:grid;grid-template-columns:repeat(4,1fr);gap:24px;margin-top:56px;padding:24px 0 28px;border-top:1px solid rgba(255,255,255,.22)}
.lp-moderno .lp-stats small{color:rgba(255,255,255,.7)}
.lp-moderno .lp-stats b{color:#fff}`;

const MINIMALISTA = `.lp-minimalista .lp-hero{text-align:center;padding:96px 0 72px}
.lp-minimalista .lp-hero h1{font-size:56px;font-weight:600}
.lp-minimalista .lp-lead{margin-left:auto;margin-right:auto}
.lp-minimalista .lp-actions{justify-content:center}
.lp-minimalista .lp-card,.lp-minimalista .lp-contacts>div,.lp-minimalista .lp-facts{border-radius:0}
.lp-minimalista .lp-alt{background:var(--bg);border-top:1px solid var(--line);border-bottom:1px solid var(--line)}
.lp-minimalista .lp-btn{border-radius:999px}`;

const CELULAR = `@media (max-width:760px){
.lp-in{padding:0 20px}
.lp-nav,.lp-cta-h{display:none}
.lp-hero{padding:40px 0 36px}
.lp-hero-grid,.lp-two{grid-template-columns:1fr;gap:28px}
.lp-hero h1,.lp-minimalista .lp-hero h1{font-size:32px}
.lp-lead{font-size:16px}
.lp-sec{padding:44px 0}
.lp-moderno .lp-stats{grid-template-columns:1fr 1fr;gap:16px;margin-top:32px}
.lp-gallery{grid-template-columns:1fr}
.lp-foot-top{flex-direction:column;gap:24px}
.lp-facts>div{border-right:0}
}`;

/** Folha de estilo da landing; a cor entra só se for `#RRGGBB` válida (senão a inicial). */
export function folhaDeEstilo(cor: string): string {
  const valida = ehCorHex(cor) ? corCanonica(cor) : CORES_SUGERIDAS[0];
  return `.lp{--a:${valida}}\n${BASE}\n${MODERNO}\n${MINIMALISTA}\n${CELULAR}\n`;
}
