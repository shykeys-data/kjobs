import { readFile } from 'node:fs/promises';
import type { Config } from '@kjobs/core';

/**
 * The staff admin lives only at /<ADMIN_PATH> (brief: private path, password plus authenticator).
 * It is a small page of its own, outside the public site's router, kept out of search engines.
 */
export async function mountAdmin(express: import('express').Express, config: Config): Promise<void> {
  const base = `/${config.ADMIN_PATH}`;
  const script = await readFile(new URL('../admin/admin.js', import.meta.url), 'utf8');
  const noindex = (res: import('express').Response) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
  };
  express.get([base, `${base}/`], (_req, res) => {
    noindex(res);
    res.type('html').send(ADMIN_HTML.replace('__SCRIPT__', `${base}/app.js`));
  });
  express.get(`${base}/app.js`, (_req, res) => {
    noindex(res);
    res.type('application/javascript').send(script);
  });
}

const ADMIN_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Korrect Jobs admin</title>
<link rel="icon" href="/favicon.ico">
<style>
:root{--navy:#042B52;--blue:#066BB8;--muted:#475569;--line:#E1E7EF;--page:#EEF2F7}
*{box-sizing:border-box}body{margin:0;background:var(--page);color:var(--navy);font-family:'Inter Variable',Inter,system-ui,-apple-system,'Segoe UI',sans-serif;line-height:1.5}
:focus-visible{outline:3px solid #0899F2;outline-offset:2px}
h1{font-size:28px;margin:16px 0 8px}h2{font-size:21px;margin:24px 0 12px}
.muted{color:var(--muted)}.small{font-size:13px}.nowrap{white-space:nowrap}
.narrow{max-width:460px;margin:48px auto;padding:0 20px}
.card{background:#fff;border:1px solid var(--line);border-radius:14px;padding:18px 20px;margin-bottom:12px}
.stack{display:flex;flex-direction:column;gap:14px}.center{align-items:center;text-align:center}
label{display:flex;flex-direction:column;gap:6px;font-size:13px;font-weight:600;color:#334155}
input,select{font:inherit;font-size:16px;border:1px solid #C7D0DC;border-radius:10px;padding:10px 12px;color:var(--navy);background:#fff}
input[type=checkbox]{width:20px;height:20px;padding:0;accent-color:var(--blue)}
.btn{font:inherit;font-weight:600;border:1px solid #C7D0DC;background:#fff;color:var(--navy);border-radius:10px;min-height:42px;padding:0 16px;cursor:pointer;transition:transform 160ms cubic-bezier(.23,1,.32,1)}
.btn:active{transform:scale(.97)}.btn[disabled]{opacity:.6}
.btn.primary{background:var(--blue);border-color:var(--blue);color:#fff}.btn.danger{color:#B91C1C;border-color:#FCA5A5}
.small-btn{min-height:34px;padding:0 12px;font-size:14px}
.linkish{background:none;border:0;color:#C7D0DC;text-decoration:underline;cursor:pointer;font:inherit;padding:4px 0}
.flash{background:#DCFCE7;color:#166534;border-radius:10px;padding:10px 14px;font-weight:600;margin:0 0 12px}.flash.bad{background:#FEF2F2;color:#991B1B}
.layout{display:grid;grid-template-columns:240px 1fr;min-height:100vh}
.side{background:var(--navy);color:#C7D0DC;padding:20px 12px;display:flex;flex-direction:column;gap:4px}
.side .brand{display:flex;align-items:center;gap:8px;padding:0 10px 16px;color:#fff;font-weight:700;font-size:13px}.side .brand img{max-width:150px;height:auto}
.side button[data-tab]{display:flex;justify-content:space-between;align-items:center;text-align:left;background:transparent;border:0;color:#C7D0DC;font:inherit;font-weight:500;padding:10px;border-radius:8px;cursor:pointer}
.side button[aria-current=page]{background:#0B3D6E;color:#fff;font-weight:700}
.count{background:#0899F2;color:#fff;border-radius:999px;font-size:12px;padding:1px 8px}
.who{margin-top:auto;padding:10px;font-size:13px;display:flex;flex-direction:column;gap:4px;overflow-wrap:anywhere}
.main{padding:24px 28px;min-width:0}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-bottom:8px}
.tile{background:#fff;border:1px solid var(--line);border-radius:12px;padding:14px 16px}.tile .l{font-size:13px;color:var(--muted)}.tile .v{font-size:26px;font-weight:700;font-variant-numeric:tabular-nums}
.row{display:flex;gap:16px;align-items:flex-start;flex-wrap:wrap}.grow{flex:1 1 320px;min-width:0;display:flex;flex-direction:column;gap:6px}
.title{font-weight:700;overflow-wrap:anywhere}
.score{flex:0 0 64px;height:64px;border-radius:12px;display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:12px}
.score b{font-size:22px}.score .ml{display:block;font-size:11px;margin-top:4px;opacity:.8}.score.high{background:#FEE2E2;color:#B91C1C}.score.mid{background:#FEF3C7;color:#B45309}.score.low{background:#DCFCE7;color:#166534}
.chips{display:flex;flex-wrap:wrap;gap:6px}.chip{background:#EEF2F7;border-radius:999px;padding:3px 10px;font-size:13px}
.actions{display:flex;flex-direction:column;gap:8px;flex:0 0 200px}
.elig{display:flex;flex-wrap:wrap;gap:10px}.elig label{flex:1 1 180px}
.detail{background:#F6F8FB;border-radius:8px;padding:8px 12px;margin:4px 0 0;white-space:pre-wrap}
.table-wrap{overflow-x:auto;padding:0}table{border-collapse:collapse;width:100%;font-size:14px}
th,td{text-align:left;padding:12px 14px;border-bottom:1px solid var(--line);vertical-align:top}th{font-size:13px;color:var(--muted)}
.pill{display:inline-block;border-radius:999px;padding:1px 8px;font-size:12px;font-weight:600}.pill.ok{background:#DCFCE7;color:#166534}.pill.warn{background:#FEF3C7;color:#92400E}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;align-items:end}
.qr svg{width:220px;height:220px}.key{font-size:18px;letter-spacing:1px;background:#F6F8FB;padding:8px 12px;border-radius:8px;overflow-wrap:anywhere}
.sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
.role-tag{display:inline-block;align-self:flex-start;background:#0B3D6E;color:#fff;border-radius:999px;padding:1px 10px;font-size:12px;font-weight:700}
.h3{font-size:17px;margin:0 0 12px}label.inline{display:flex;align-items:center;gap:10px;font-weight:600;min-height:44px}.two{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:12px;margin-bottom:12px}.two .card{margin:0}
.num{text-align:right;font-variant-numeric:tabular-nums}
.bars{display:flex;align-items:flex-end;gap:6px;height:160px}.bar{flex:1;max-width:48px;display:flex;flex-direction:column;align-items:center;gap:4px;height:100%;justify-content:flex-end}
.bar span{display:block;width:100%;background:#0899F2;border-radius:4px 4px 0 0;min-height:2px}.bar small{font-size:11px;color:var(--muted)}
.alert-card{border-color:#FCA5A5;background:#FEF2F2}.alert-card ul{margin:8px 0 12px;padding-left:18px}
.filters{grid-template-columns:2fr 1fr 1fr auto}.pager{display:flex;align-items:center;justify-content:center;gap:12px;margin:12px 0}
.pill.off{background:#EEF2F7;color:#475569}.editor .wide{grid-column:1/-1}.row-btns{display:flex;gap:8px}
.key.block{display:block;margin:10px 0;font-size:14px}
a.btn{display:inline-flex;align-items:center;text-decoration:none}
@media (max-width:760px){.filters{grid-template-columns:1fr}}
@media (max-width:760px){.layout{grid-template-columns:1fr}.side{flex-direction:row;flex-wrap:wrap;padding:12px}.side .brand{width:100%;padding-bottom:6px}.who{margin:0;width:100%}.main{padding:16px}.actions{flex-basis:100%}}
@media (prefers-reduced-motion:reduce){.btn{transition:none}.btn:active{transform:none}}
</style>
</head>
<body><div id="app"><p class="narrow muted">Loading…</p></div><script type="module" src="__SCRIPT__"></script></body>
</html>`;
