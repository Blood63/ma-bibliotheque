/* Ma bibliothèque — tests de bout en bout (Chrome sans interface, puppeteer-core), exécutés par GitHub Actions et en local.
   Données 100 % fictives générées ici (aucune donnée personnelle), aucun réseau réel : toutes les origines externes sont simulées
   (interception des requêtes), le « GitHub » est un faux (tests/fakegh.js) — aucune écriture dans un vrai gist.
   Usage : node tests/e2e.test.js      (variables : CHROME=/usr/bin/google-chrome, TZ=Europe/Paris|UTC, PUPPETEER=puppeteer-core) */
const http = require('http'), fs = require('fs'), path = require('path');
const puppeteer = require(process.env.PUPPETEER || 'puppeteer-core');
const ROOT = path.resolve(__dirname, '..');
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const W = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0; const out = [];
const ok = (c, name, extra) => { if (c) { pass++; out.push('  ✔ ' + name); } else { fail++; out.push('  ✘ ' + name + (extra !== undefined ? ' → ' + JSON.stringify(extra).slice(0, 400) : '')); } };
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), swSrc = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
const VER = (html.match(/const APP_VERSION = '([^']+)'/) || [])[1], SWC = (swSrc.match(/const CACHE = '([^']+)'/) || [])[1];

// ---- serveur statique local (aucune dépendance)
const MIME = {'.html':'text/html; charset=utf-8', '.js':'text/javascript', '.json':'application/json', '.webmanifest':'application/manifest+json', '.png':'image/png', '.wasm':'application/wasm', '.css':'text/css'};
const server = http.createServer((q, s) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html'; const f = path.join(ROOT, u);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end('404'); }
  s.writeHead(200, {'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache'}); fs.createReadStream(f).pipe(s); });

// ---- données fictives
function DBFIX(n = 60) { const now = Date.now(), D = 864e5, books = [];
  for (let i = 0; i < n; i++) books.push({id:'fx' + i, lib:i % 5 === 4 ? 'l2' : 'l1', type:i % 4 === 0 ? 'BD' : 'Livre', format:'papier', title:(i % 6 === 0 ? 'Série fictive ' + (i % 12) + ' – tome ' : 'Roman fictif n°') + i, author:'Auteur ' + (i % 7), series:i % 6 === 0 ? 'Série fictive ' + (i % 12) : '', volume:i % 6 === 0 ? (i % 5) + 1 : null,
    isbn:'', cover:'', genre:'Roman', status:i % 9 === 8 ? 'envie' : 'possede', read:i % 3 === 0, dateRead:i % 3 === 0 ? '2026-0' + (1 + i % 9) + '-1' + (i % 9) : '', rating:i % 3 === 0 ? 3 + i % 3 : 0, notes:'', summary:'Résumé fictif ' + i, addedAt:now - (n - i) * D, updatedAt:now - (n - i) * D});
  return {version:3, books, series:{}, goals:{monthly:2, yearly:24, updatedAt:1}, libs:{l1:{name:'Ma bibliothèque'}, l2:{name:'Bibliothèque 2'}}, tomb:{b:{}}, mergeLog:[]}; }

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r)); const BASE = 'http://127.0.0.1:' + server.address().port + '/';
  const br = await puppeteer.launch({executablePath:CHROME, args:['--no-sandbox', '--disable-gpu'], headless:'new'});
  const hits = {gb:0, other:[]}; let GB_MODE = 429;
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  const CORS = {'access-control-allow-origin':'*', 'access-control-allow-headers':'*'};
  async function page(ctx, GHS) { const p = await ctx.newPage(); await p.setViewport({width:390, height:844, isMobile:true, hasTouch:true}); await p.emulateTimezone(process.env.TZ || 'Europe/Paris');
    p.errs = []; p.csp = []; p.on('pageerror', e => p.errs.push(e.message)); p.on('dialog', d => d.accept());
    p.on('console', m => { const t = m.text(); if (/Content Security Policy|violates the following/i.test(t)) p.csp.push(t.slice(0, 200)); else if (m.type() === 'error' && !/Failed to load resource|ERR_|404|429|CORS policy/.test(t)) p.errs.push(t.slice(0, 200)); });
    await p.evaluateOnNewDocument(() => { window.__v = []; document.addEventListener('securitypolicyviolation', e => window.__v.push(e.effectiveDirective + ' ' + e.blockedURI)); });
    await p.setRequestInterception(true);
    p.on('request', r => { const u = r.url(); if (u.startsWith(BASE) || u.startsWith('data:') || u.startsWith('blob:')) return r.continue();
      if (GHS && GHS.handle(r)) return; const h = new URL(u).hostname;
      if (/googleapis\.com$/.test(h) && /\/books\//.test(u)) { hits.gb++;
        if (GB_MODE === '403q') return r.respond({status:403, headers:CORS, body:'{"error":{"errors":[{"domain":"usageLimits","reason":"dailyLimitExceeded"}],"code":403,"message":"Quota exceeded"}}'});
        if (GB_MODE === '403') return r.respond({status:403, headers:CORS, body:'{"error":{"code":403,"message":"forbidden"}}'});
        return r.respond(GB_MODE === 429 ? {status:429, headers:CORS, body:'{"error":{"code":429}}'} : {status:200, headers:CORS, body:'{"items":[]}'}); }
      if (/nocache500/.test(u)) return r.respond({status:500, headers:{'content-type':'image/png', ...CORS}, body:PNG});
      hits.other.push(h);
      if (/\.(png|jpe?g|gif)(\?|$)/.test(u) || /\/couverture|\/b\/(id|isbn)\//.test(u) || /amazon/.test(h)) return r.respond({status:200, headers:{'content-type':'image/png', ...CORS}, body:PNG});
      if (/fonts\.googleapis/.test(h)) return r.respond({status:200, headers:{'content-type':'text/css', ...CORS}, body:'/* police simulée */'});
      return r.respond({status:200, headers:{'content-type':'application/json', ...CORS}, body:'{}'}); });
    return p; }
  const seed = async (p, db) => { await p.goto(BASE + 'index.html', {waitUntil:'networkidle0'}); await p.evaluate(d => { localStorage.clear(); localStorage.setItem('maBibliotheque.v1', JSON.stringify(d)); }, db || DBFIX()); await p.reload({waitUntil:'networkidle0'}); await W(500); };
  const viol = p => p.evaluate(() => window.__v.slice());
  const unnamed = p => p.evaluate(() => { const bad = []; const nm = el => { const al = (el.getAttribute('aria-label') || '').trim(); if (al) return al; const lb = el.getAttribute('aria-labelledby'); if (lb) { const t = lb.split(/\s+/).map(i => (document.getElementById(i) || {}).textContent || '').join('').trim(); if (t) return t; }
      const t = (el.textContent || '').trim(); if (t) return t; if ((el.getAttribute('title') || '').trim()) return el.getAttribute('title'); const im = el.querySelector('img[alt]'); if (im && im.alt.trim()) return im.alt; const sv = el.querySelector('svg title'); if (sv && sv.textContent.trim()) return sv.textContent;
      if (el.id && document.querySelector('label[for="' + el.id + '"]')) return 'label'; if (el.closest('label')) return 'label'; if ((el.getAttribute('placeholder') || '').trim()) return 'placeholder'; return ''; };
    for (const el of document.querySelectorAll('button,[role=button],[role=radio],[role=tab],a[href],select,input:not([type=hidden]),textarea')) { if (!el.checkVisibility({visibilityProperty:true})) continue; if (el.closest('[aria-hidden=true],[inert]')) continue; if (!nm(el)) bad.push((el.id || el.className || el.tagName) + ' ' + el.outerHTML.slice(0, 90)); } return bad; });

  // ---------- 1. Chargement, version, pages ----------
  out.push('1. Chargement, version, pages');
  { const ctx = await br.createBrowserContext(), p = await page(ctx); await seed(p);
    const st = await p.evaluate(() => ({v:APP_VERSION, n:DB.books.length, title:document.title}));
    ok(VER === '4.6.0' && SWC === 'ma-bibliotheque-v22', 'version 4.6.0 et cache ma-bibliotheque-v22', {VER, SWC});
    ok(VER && st.v === VER, 'version de l\'application = version du code (' + VER + ')', st); ok(/^ma-bibliotheque-v\d+$/.test(SWC || ''), 'cache du service worker : ' + SWC); ok(st.n === 60, '60 livres fictifs chargés', st.n);
    for (const pg of ['home', 'lib', 'series', 'stats', 'data', 'home']) { await p.evaluate(x => show(x), pg); await W(250); }
    await p.evaluate(() => { openDetail(getBook('fx3')); }); await W(700); const d = await p.evaluate(() => ({open:document.body.classList.contains('detail-open'), t:document.getElementById('dTitle').textContent})); ok(d.open && /Roman fictif/.test(d.t), 'fiche détail d\'un livre ouverte', d);
    await p.keyboard.press('Escape'); await W(300);
    ok(p.errs.length === 0, 'aucune erreur JavaScript', p.errs); ok((await viol(p)).length === 0 && p.csp.length === 0, 'aucune violation CSP', [await viol(p), p.csp]); await ctx.close(); }

  // ---------- 2. CSP ----------
  out.push('2. Politique de sécurité du contenu (CSP)');
  { const ctx = await br.createBrowserContext(), p = await page(ctx); await seed(p);
    const csp = await p.evaluate(() => { const m = document.querySelector('meta[http-equiv="Content-Security-Policy"]'); const o = {}; if (m) m.content.split(';').forEach(x => { const t = x.trim().split(/\s+/); if (t[0]) o[t[0]] = t.slice(1); }); return o; });
    ok(csp['default-src'] && csp['default-src'].join() === "'self'", 'CSP présente, default-src \'self\'', csp['default-src']);
    const C = csp['connect-src'] || []; const ORIGINS = ['https://openlibrary.org', 'https://catalogue.bnf.fr', 'https://www.sudoc.fr', 'https://www.googleapis.com', 'https://graphql.anilist.co', 'https://fr.wikipedia.org', 'https://api.github.com', 'https://gist.githubusercontent.com'];
    ok(ORIGINS.every(o => C.includes(o)), 'connect-src : toutes les sources de l\'appli (ISBN, sorties, synchro)', C); ok(!C.some(x => x === '*' || x === 'https:' || x === 'http:'), 'connect-src : sans joker', C);
    ok(csp['script-src'] && !csp['script-src'].includes("'unsafe-eval'") && !csp['script-src'].some(x => /^https?:/.test(x)) && csp['object-src'] && csp['object-src'].join() === "'none'" && csp['base-uri'] && csp['frame-src'] && csp['frame-src'].join() === "'none'", 'CSP : pas de unsafe-eval, aucun script externe, object-src none, frame-src none, base-uri', csp);
    // chaque origine déclarée est réellement joignable (aucune violation), une origine inconnue est bloquée
    const r = await p.evaluate(async O => { const res = {}; for (const o of O) { try { await fetch(o + '/sonde', {mode:'cors'}); res[o] = 'ok'; } catch (e) { res[o] = 'bloqué ' + e.message; } } return res; }, ORIGINS);
    ok(Object.values(r).every(v => v === 'ok') && (await viol(p)).length === 0, 'chaque origine déclarée est joignable sans violation CSP', [r, await viol(p)]);
    const bl = await p.evaluate(async () => { let r1 = 'ok'; try { await fetch('https://exemple-non-autorise.invalid/x?token=1'); } catch (e) { r1 = 'bloqué'; } const im = new Image(); im.src = 'http://exemple-non-autorise.invalid/a.png'; const sc = document.createElement('script'); sc.src = 'https://cdn.exemple-non-autorise.invalid/x.js'; document.head.appendChild(sc);
      await new Promise(r => setTimeout(r, 400)); return {r1, v:window.__v.slice()}; });
    ok(bl.r1 === 'bloqué' && bl.v.some(x => /^connect-src/.test(x)) && bl.v.some(x => /^img-src/.test(x)) && bl.v.some(x => /^script-src/.test(x)), 'origines inconnues bloquées : requête (connect-src), image http (img-src), script externe (script-src)', bl.v);
    // une couverture https quelconque s'affiche, la police Google aussi
    const imgOK = await p.evaluate(() => new Promise(res => { const im = new Image(); im.onload = () => res(im.naturalWidth); im.onerror = () => res(0); im.src = 'https://covers.openlibrary.org/b/isbn/9782070408504-M.jpg'; })); ok(imgOK > 0, 'couverture https (Open Library) autorisée par img-src', imgOK);
    // lecteur de code-barres WebAssembly embarqué sous CSP (wasm-unsafe-eval, 'self')
    const wasm = await p.evaluate(async () => { try { delete window.BarcodeDetector; detP = null; const d = await getDetector(); return typeof d.detect === 'function' ? 'ok' : 'pas de detect'; } catch (e) { return 'ERR ' + e.message; } });
    ok(wasm === 'ok', 'lecteur de code-barres (ZXing WebAssembly embarqué) chargé sous CSP', wasm);
    ok(!(await viol(p)).some(x => /wasm|script-src-elem 'self'/.test(x)) && p.errs.length === 0, 'CSP : le module WebAssembly n\'a déclenché aucune violation ni erreur', [await viol(p), p.errs]); await ctx.close(); }

  // ---------- 3. Google Books : pause après un 429 ----------
  out.push('3. Google Books : pause après un 429');
  { const ctx = await br.createBrowserContext(), p = await page(ctx); await seed(p); hits.gb = 0; GB_MODE = 429;
    const a = await p.evaluate(async () => { const r1 = await lookupGB('9782070408504'); return {r1, paused:gbPaused(), until:GB_COOL.until - Date.now()}; });
    ok(a.r1 === null && a.paused && a.until > 14 * 60e3 && a.until <= 3600e3 + 1000 && hits.gb === 1, 'un 429 : 1 seule requête, pause de 15 min à 1 h', [a, hits.gb]);
    const b = await p.evaluate(async () => { const x = await lookupGB('9782253006329'); const y = await searchGB('Dune', 'Herbert'); let z = null; try { z = await lookupISBN('9782070408504'); } catch (e) { z = 'ERR ' + e.message; } return {x, y, z: typeof z === 'string' ? z : 'ok'}; });
    ok(hits.gb === 1 && b.x === null && Array.isArray(b.y) && b.y.length === 0 && b.z !== undefined && !/ERR/.test(b.z), 'pendant la pause : plus aucune requête Google Books (ISBN, recherche, chaîne complète)', [hits.gb, b]);
    GB_MODE = 200; await p.evaluate(() => { GB_COOL.until = Date.now() - 1; }); const c = await p.evaluate(async () => { await lookupGB('9782070408504'); return gbPaused(); }); ok(hits.gb === 2 && c === false, 'pause écoulée : Google Books de nouveau interrogé', [hits.gb, c]);
    const keys = await p.evaluate(() => Object.keys(localStorage).filter(k => /gb|google|cool/i.test(k))); ok(keys.length === 0, 'la pause n\'est pas enregistrée (mémoire de session)', keys);
    ok(p.errs.length === 0, 'Google Books : aucune erreur JS', p.errs); await ctx.close(); }

  // ---------- 4. Accessibilité : noms des boutons ----------
  out.push('4. Accessibilité : noms accessibles');
  { const ctx = await br.createBrowserContext(), p = await page(ctx); await seed(p);
    await p.evaluate(() => { const b = document.createElement('button'); b.id = 'temoin'; document.body.appendChild(b); }); ok((await unnamed(p)).length === 1, 'témoin : le détecteur repère bien un bouton sans nom'); await p.evaluate(() => document.getElementById('temoin').remove());
    for (const pg of ['home', 'lib', 'series', 'stats', 'data']) { await p.evaluate(x => show(x), pg); await W(300); const bad = await unnamed(p); ok(bad.length === 0, 'page « ' + pg + ' » : aucun bouton / champ sans nom accessible (feuilles fermées exclues)', bad); }
    await p.evaluate(() => show('lib')); await W(200);
    await p.evaluate(() => { openDetail(getBook('fx3')); }); await W(800); let bad = await unnamed(p); ok(bad.length === 0, 'fiche détail ouverte (livre non lu) : tous les boutons ont un nom', bad);
    const names = await p.evaluate(() => ['dRead', 'dStatus', 'dCopy', 'dDel', 'dEdit', 'dClose'].map(i => [i, (document.getElementById(i).getAttribute('aria-label') || document.getElementById(i).textContent).trim()])); ok(names.every(n => n[1]), 'dRead / dStatus / dCopy / dDel / dEdit / dClose : noms présents', names);
    await p.keyboard.press('Escape'); await W(500);
    await p.evaluate(() => { openDetail(getBook('fx0')); }); await W(800); bad = await unnamed(p); ok(bad.length === 0, 'fiche détail ouverte (livre lu) : tous les boutons ont un nom', bad); await p.keyboard.press('Escape'); await W(500);
    const closed = await p.evaluate(() => { const o = {}; for (const i of ['dRead', 'dStatus', 'dCopy']) { const e = document.getElementById(i); o[i] = getComputedStyle(e).visibility; } return o; }); ok(Object.values(closed).every(v => v === 'hidden'), 'fiche fermée : ses boutons sont masqués aux lecteurs d\'écran (visibility:hidden)', closed);
    await p.evaluate(() => openAdd('manual')); await W(700); bad = await unnamed(p); ok(bad.length === 0, 'formulaire d\'ajout ouvert : tous les champs / boutons ont un nom', bad);
    ok(p.errs.length === 0, 'accessibilité : aucune erreur JS', p.errs); await ctx.close(); }

  // ---------- 5. Synchro (faux GitHub), deux appareils ----------
  out.push('5. Synchro avec un faux GitHub, deux appareils');
  { const GHS = require('./fakegh')(); const ctxA = await br.createBrowserContext(), ctxB = await br.createBrowserContext(); const A = await page(ctxA, GHS), B = await page(ctxB, GHS);
    await seed(A); await seed(B, {version:3, books:[], series:{}, goals:{monthly:2, yearly:24, updatedAt:1}, libs:{l1:{name:'Ma bibliothèque'}, l2:{name:'Bibliothèque 2'}}, tomb:{b:{}}, mergeLog:[]});
    for (const x of [A, B]) await x.evaluate(() => { saveSyncCfg({token:'ghp_test', gistId:'', lastSync:0, auto:false}); });
    ok(await A.evaluate(() => syncNow({silent:true})), 'A : première synchro (création du gist factice)'); ok(GHS.patches.length >= 1, 'A : gist factice écrit', GHS.patches.length);
    ok(await B.evaluate(() => syncNow({silent:true})) && await B.evaluate(() => DB.books.length) === 60, 'B (vide) : récupère les 60 livres');
    await B.evaluate(() => { const b = DB.books.find(x => x.id === 'fx5'); b.notes = 'modif B'; b.updatedAt = Date.now(); DB.books.push({id:'nv1', lib:'l1', type:'Livre', format:'papier', title:'Livre ajouté sur B', author:'Auteur Z', series:'', volume:null, isbn:'', cover:'', genre:'', status:'possede', read:false, dateRead:'', rating:0, notes:'', summary:'', addedAt:Date.now(), updatedAt:Date.now()}); save(); });
    await B.evaluate(() => syncNow({silent:true})); await A.evaluate(() => syncNow({silent:true}));
    const a = await A.evaluate(() => ({n:DB.books.length, n5:getBook('fx5').notes, nv:!!getBook('nv1')})); ok(a.n === 61 && a.n5 === 'modif B' && a.nv, 'A reçoit l\'ajout et la modification de B, sans doublon', a);
    await A.evaluate(() => { const i = DB.books.findIndex(x => x.id === 'fx7'); const o = DB.books.splice(i, 1)[0]; DB.tomb.b['fx7'] = Math.max(Date.now(), (o.updatedAt || 0) + 1); save(); }); await A.evaluate(() => syncNow({silent:true})); await B.evaluate(() => syncNow({silent:true}));
    ok(await B.evaluate(() => !getBook('fx7') && DB.books.length === 60), 'suppression de A propagée à B (pierre tombale)');
    ok(A.errs.length + B.errs.length === 0 && (await viol(A)).length + (await viol(B)).length === 0, 'synchro : aucune erreur JS ni violation CSP', [A.errs, B.errs, await viol(A), await viol(B)]); await ctxA.close(); await ctxB.close(); }

  // ---------- 6. Service worker et hors ligne ----------
  out.push('6. Service worker, hors ligne');
  { const ctx = await br.createBrowserContext(), p = await page(ctx); await seed(p); await p.evaluate(() => navigator.serviceWorker.ready); await p.reload({waitUntil:'networkidle0'}); await W(2000);
    const c = await p.evaluate(async () => ({ctl:!!navigator.serviceWorker.controller, keys:await caches.keys(), v:APP_VERSION}));
    ok(c.ctl && c.keys.includes(SWC) && c.keys.filter(k => /^ma-bibliotheque-v\d+$/.test(k)).length === 1, 'service worker actif, un seul cache d\'appli (' + SWC + ')', c);
    await p.setOfflineMode(true); await p.reload({waitUntil:'load'}); await W(1500);
    const o = await p.evaluate(() => ({n:DB.books.length, v:APP_VERSION, home:!!document.querySelector('#p-home.on')})); ok(o.n === 60 && o.v === VER && o.home, 'hors ligne : l\'appli se recharge avec ses données', o);
    ok(p.errs.length === 0, 'hors ligne : aucune erreur JS', p.errs); await ctx.close(); }

  // ---------- 7. Lot 1 : fenêtres, import, course de synchro, photos, Play, quota, ISBN ----------
  out.push('7. Lot 1 — deux fenêtres, JSON illisible, import, course gist');
  { const ctx = await br.createBrowserContext(), A = await page(ctx), B = await page(ctx);
    await seed(A, DBFIX(2));
    await B.goto(BASE + 'index.html', {waitUntil:'networkidle0'});
    await B.waitForFunction(() => DB && DB.books && DB.books.length === 2);
    await A.evaluate(() => { DB.books.push(normBook({id:'winA', title:'Fenêtre A', type:'Livre', status:'possede', lib:'l1', addedAt:Date.now(), updatedAt:Date.now()})); commit(); });
    await B.waitForFunction(() => DB.books.some(b => b.id === 'winA'), {timeout:8000});
    await B.evaluate(() => { const b = getBook('fx0'); b.notes = 'depuis B'; b.updatedAt = Date.now(); commit(); });
    await A.waitForFunction(() => { const b = getBook('fx0'); return b && b.notes === 'depuis B' && DB.books.some(x => x.id === 'winA'); }, {timeout:8000});
    const both = await A.evaluate(() => { const raw = JSON.parse(localStorage.getItem('maBibliotheque.v1')); return raw.books.some(b => b.id === 'winA') && raw.books.some(b => b.id === 'fx0' && b.notes === 'depuis B'); });
    ok(both, 'deux fenêtres : fusion avant écriture, aucune n’écrase l’autre', both);
    ok(A.errs.length + B.errs.length === 0, 'deux fenêtres : aucune erreur JS', A.errs.concat(B.errs));
    await ctx.close(); }

  { const ctx = await br.createBrowserContext(), p = await page(ctx); await seed(p, DBFIX(3));
    await p.evaluate(() => { localStorage.removeItem('maBibliotheque.v1.backup.auto'); localStorage.setItem('maBibliotheque.v1', '{"books":"non"}'); });
    await p.reload({waitUntil:'networkidle0'});
    await p.waitForFunction(v => { const el=document.getElementById('verInfo'); return !!(el && el.textContent.includes('v'+v)); }, {timeout:8000}, VER);
    const bad = await p.evaluate(() => ({n:DB.books.length, raw:localStorage.getItem('maBibliotheque.v1.illisible'), saved:localStorage.getItem('maBibliotheque.v1')}));
    ok(bad.n === 0 && bad.raw === '{"books":"non"}' && JSON.parse(bad.saved).books.length === 0, 'JSON illisible sans sauvegarde : copie brute gardée, base vide seulement ensuite', bad);
    const bkDb = await p.evaluate(() => { const d = JSON.parse(localStorage.getItem('maBibliotheque.v1')); d.books = [{id:'sauve', title:'Restauré', type:'Livre', status:'possede', lib:'l1', addedAt:1, updatedAt:1}]; return d; });
    await p.evaluate(async (d) => { await idbPut('kv', 'backup', {at:Date.now(), reason:'test', db:d}); localStorage.setItem('maBibliotheque.v1', '{cassé'); }, bkDb);
    await p.reload({waitUntil:'networkidle0'});
    await p.waitForFunction(() => DB && DB.books && DB.books.some(b => b.id === 'sauve'), {timeout:8000});
    const raw2 = await p.evaluate(() => localStorage.getItem('maBibliotheque.v1.illisible'));
    ok(raw2 === '{cassé', 'restauration IndexedDB : la chaîne illisible est conservée', raw2);
    ok(p.errs.length === 0, 'JSON illisible : aucune erreur JS', p.errs); await ctx.close(); }

  { const GHS = require('./fakegh')(); const ctx = await br.createBrowserContext(), p = await page(ctx, GHS); await seed(p, DBFIX(3));
    await p.evaluate(() => saveSyncCfg({token:'ghp_test', gistId:'', lastSync:0, auto:false}));
    ok(await p.evaluate(() => syncNow({silent:true})), 'import : gist factice créé');
    const rep = await p.evaluate(() => {
      const keep = JSON.parse(JSON.stringify(getBook('fx0')));
      const inc = {version:3, books:[keep], series:{}, goals:{monthly:4, yearly:null, updatedAt:Date.now()}, libs:JSON.parse(JSON.stringify(DB.libs)), tomb:{b:{}}};
      const n = importText(JSON.stringify(inc), 'import.json', true);
      return {n, fx1:!!getBook('fx1'), tomb:DB.tomb.b.fx1 > 0, monthly:DB.goals.monthly, nBooks:DB.books.length};
    });
    ok(rep.n === 1 && rep.nBooks === 1 && !rep.fx1 && rep.tomb && rep.monthly === 4, 'import Remplacer : pierre tombale + objectifs du fichier', rep);
    ok(await p.evaluate(() => syncNow({silent:true})), 'import : synchro après remplacement');
    const g = JSON.parse(GHS.GIST.files['ma-bibliotheque-data.json']);
    ok(!g.books.some(b => b.id === 'fx1') && g.books.some(b => b.id === 'fx0') && g.tomb && g.tomb.b && g.tomb.b.fx1, 'le gist ne ramène pas le livre remplacé', g.books.map(b => b.id));
    const merged = await p.evaluate(() => {
      const old = {version:3, books:[{id:'fx1', title:'Ancien', type:'Livre', status:'possede', updatedAt:1}, {id:'fx0', title:'Garde', type:'Livre', status:'possede', updatedAt:1}], series:{}, tomb:{b:{}}, goals:{monthly:2, updatedAt:1}, libs:DB.libs};
      const m = mergeDB(old, JSON.parse(JSON.stringify(DB)));
      return {fx1:m.books.some(b => b.id === 'fx1'), fx0:m.books.some(b => b.id === 'fx0')};
    });
    ok(merged.fx0 && !merged.fx1, 'fusion avec un gist ancien : la pierre tombale gagne', merged);
    const csv = await p.evaluate(() => {
      const n = importText('Titre;Auteur\nSeul roman;Auteur Z\n', 'livres.csv', true);
      return {n, len:DB.books.length, monthly:DB.goals && DB.goals.monthly, libs:!!(DB.libs && DB.libs.l1 && DB.libs.l1.name), ver:DB.version, tombs:Object.keys(DB.tomb.b).length};
    });
    ok(csv.n === 1 && csv.len === 1 && csv.monthly === 5 && csv.libs && csv.ver >= 3 && csv.tombs >= 1, 'CSV Remplacer passe par migrate (objectifs, bibliothèques) et tombe les anciens ids', csv);
    const listsBefore = GHS.lists;
    GHS.mutateAt = GHS.lists + 2;
    GHS.mutateFn = S => S.change(gs => {
      const data = JSON.parse(gs.files['ma-bibliotheque-data.json']);
      data.books.push({id:'raceB', lib:'l1', type:'Livre', format:'papier', title:'Livre course', author:'Z', series:'', volume:null, isbn:'', cover:'', genre:'', status:'possede', read:false, dateRead:'', rating:null, notes:'', summary:'', addedAt:Date.now(), updatedAt:Date.now()});
      gs.files['ma-bibliotheque-data.json'] = JSON.stringify(data);
    });
    const raced = await p.evaluate(async () => { const b = getBook(DB.books[0].id); b.notes = 'course locale'; b.updatedAt = Date.now(); save(); return syncNow({silent:true}); });
    const after = JSON.parse(GHS.GIST.files['ma-bibliotheque-data.json']);
    ok(GHS.lists === listsBefore + 2, 'course : une relecture de la liste juste avant le PATCH', {before:listsBefore, after:GHS.lists, mutateAt:listsBefore + 2});
    ok(raced && after.books.some(b => b.id === 'raceB') && after.books.some(b => b.notes === 'course locale'), 'course de synchro : relecture du gist avant PATCH, les deux écritures restent', {raced, ids:after.books.map(b => b.id), notes:after.books.map(b => b.notes)});
    ok(p.errs.length === 0, 'import / course : aucune erreur JS', p.errs); await ctx.close(); }

  out.push('8. Lot 1 — photos, Play, Google Books 403, ISBN, quota, graphique');
  { const ctx = await br.createBrowserContext(), p = await page(ctx); await seed(p, DBFIX(2));
    const ph = await p.evaluate(async () => {
      const u = 'data:image/jpeg;base64,/9j/AAAA';
      const stored = await phStore('pmabcd123xyz', u);
      DB.books.push(normBook({id:'ph1', title:'Avec photo', type:'Livre', status:'possede', lib:'l1', photo:'pmabcd123xyz', cover:u, addedAt:1, updatedAt:1}));
      save();
      return stored;
    });
    ok(ph === true, 'photo HD stockée');
    await p.reload({waitUntil:'networkidle0'});
    await p.waitForFunction(() => PH && PH.has('pmabcd123xyz'), {timeout:8000});
    ok(true, 'démarrage : une photo IndexedDB n’est pas purgée aveuglément');
    const kept = await p.evaluate(async () => { phPruneKeys(['pmabcd123xyz']); return PH.has('pmabcd123xyz'); });
    ok(kept, 'purge : photo encore référencée par un livre conservée', kept);
    const gone = await p.evaluate(() => { delBooks([getBook('ph1')]); const still = PH.has('pmabcd123xyz'); phPruneKeys(['pmabcd123xyz']); return {still, after:PH.has('pmabcd123xyz')}; });
    ok(gone.still === true && gone.after === false, 'purge seulement après suppression locale effective', gone);

    const det = await p.evaluate(() => ({
      gmail:playReferrer('android-app://com.google.android.gm'),
      pkg:playReferrer('android-app://io.github.blood63.mabibliotheque'),
      evil:playReferrer('android-app://io.github.blood63.mabibliotheque.evil'),
      legacy:(()=>{ sessionStorage.setItem('mb.play','1'); const v=detectPlayApp(); sessionStorage.removeItem('mb.play'); return v; })(),
      badIsbn:isbn13('2723488153'), okIsbn:isbn13('2723488152'),
      feb:isoDate('31/02/2027'), leap:isoDate('29/02/2024'),
      bnfNov:MBRel.bnfYears(2026, Date.UTC(2026,10,15,12,0,0)).join(','),
      bnfOct:MBRel.bnfYears(2026, Date.UTC(2026,9,15,12,0,0)).join(',')
    }));
    ok(det.gmail === false && det.pkg === true && det.evil === false && det.legacy === false, 'Play : pas tout android-app://, paquet exact, ancien drapeau « 1 » ignoré', det);
    ok(det.badIsbn === '' && det.okIsbn === '9782723488150' && det.feb === '' && det.leap === '2024-02-29', 'ISBN-10 invalide et 31/02 rejetés dans la page', det);
    ok(det.bnfNov === '2024,2025,2026,2027' && det.bnfOct === '2024,2025,2026', 'BnF novembre / octobre', det);
    const sessionPlay = await p.evaluate(async () => {
      sessionStorage.removeItem('mb.play'); playApp = false;
      window.getDigitalGoodsService = async () => ({getDetails:async () => [], listPurchases:async () => []});
      await refreshPremium();
      return {play:playApp, flag:sessionStorage.getItem('mb.play')};
    });
    ok(sessionPlay.play === true && sessionPlay.flag === 'ok', 'getDigitalGoodsService réel active le mode Play', sessionPlay);

    hits.gb = 0; GB_MODE = '403q';
    const q403 = await p.evaluate(async () => { GB_COOL.until = 0; const r1 = await lookupGB('9782070408504'); const paused = gbPaused(); const r2 = await lookupGB('9782253006329'); return {r1, paused, until:GB_COOL.until - Date.now(), r2}; });
    ok(q403.r1 === null && q403.r2 === null && q403.paused && q403.until > 14 * 60e3 && hits.gb === 1, '403 quota Google Books : même pause qu’un 429, une seule requête', [q403, hits.gb]);
    hits.gb = 0; GB_MODE = '403';
    const nq = await p.evaluate(async () => { GB_COOL.until = 0; await lookupGB('9782070408504'); const paused = gbPaused(); await lookupGB('9782253006329'); return paused; });
    ok(nq === false && hits.gb === 2, '403 sans quota : pas de pause, les requêtes continuent', [nq, hits.gb]);
    GB_MODE = 429;

    const look = await p.evaluate(async () => {
      const orig = lookupISBN;
      lookupISBN = () => { throw new Error('coupure'); };
      doLookup.busy = null;
      document.getElementById('f_isbn').value = '9782723488150';
      try { await doLookup(); } catch (e) {}
      const msg = document.getElementById('lookupMsg').textContent;
      const busy = doLookup.busy;
      lookupISBN = async () => ({title:'Livre fictif', src:'Test', author:'A'});
      document.getElementById('f_isbn').value = '9782723488150';
      await doLookup();
      const msg2 = document.getElementById('lookupMsg').textContent;
      lookupISBN = orig;
      return {msg, busy, msg2};
    });
    ok(look.msg === 'Catalogues injoignables' && look.busy == null && /Trouvé via Test/.test(look.msg2), 'doLookup : catch, message, busy libéré', look);

    const quota = await p.evaluate(() => {
      const orig = Storage.prototype.setItem;
      Storage.prototype.setItem = function(k, v){ if (k === 'maBibliotheque.v1') throw new DOMException('quota', 'QuotaExceededError'); return orig.call(this, k, v); };
      let res;
      try {
        const b = getBook('fx0'); const prev = b.notes; b.notes = 'ne doit pas passer pour enregistré'; b.updatedAt = Date.now();
        const okSave = save();
        const msg = document.getElementById('toast').textContent;
        res = {okSave, msg, notes:JSON.parse(localStorage.getItem('maBibliotheque.v1')).books.find(x => x.id === 'fx0').notes, prev};
      } finally { Storage.prototype.setItem = orig; }
      return res;
    });
    ok(quota.okSave === false && /pas enregistr/.test(quota.msg) && /JSON/.test(quota.msg) && quota.notes !== 'ne doit pas passer pour enregistré', 'QuotaExceededError : avertissement, disque inchangé', quota);

    await p.evaluate(() => { playApp = false; sessionStorage.removeItem('mb.play'); show('stats'); }); await W(300);
    const aria = await p.evaluate(() => ({m:(document.querySelector('#chMonth svg') || {}).getAttribute && document.querySelector('#chMonth svg').getAttribute('aria-label'), y:(document.querySelector('#chYear svg') || {}).getAttribute && document.querySelector('#chYear svg').getAttribute('aria-label')}));
    ok(aria.m === 'Lectures par mois' && aria.y === 'Lectures par année', 'graphique annuel : aria-label adapté', aria);
    ok(p.errs.length === 0, 'lot 1 (page) : aucune erreur JS', p.errs); await ctx.close(); }

  out.push('9. Cache du service worker : pas les réponses en erreur');
  { const ctx = await br.createBrowserContext(), p = await page(ctx); await seed(p); await p.evaluate(() => navigator.serviceWorker.ready); await p.reload({waitUntil:'networkidle0'});
    await p.waitForFunction(() => navigator.serviceWorker.controller);
    const swT = br.targets().find(t => t.type() === 'service_worker' && /sw\.js/.test(t.url()));
    ok(!!swT, 'cible service worker pour intercepter sans réseau réel', swT && swT.url());
    const cdp = await swT.createCDPSession();
    await cdp.send('Fetch.enable', {patterns:[{urlPattern:'*://covers.openlibrary.org/*', requestStage:'Request'}]});
    const paused = [];
    cdp.on('Fetch.requestPaused', async ev => {
      const status = /nocache500/.test(ev.request.url) ? 500 : 200;
      paused.push(status + ' ' + ev.request.url.slice(-32));
      try { await cdp.send('Fetch.fulfillRequest', {requestId:ev.requestId, responseCode:status, responseHeaders:[{name:'Content-Type', value:'image/png'},{name:'Access-Control-Allow-Origin', value:'*'},{name:'Cache-Control', value:'no-store'}], body:PNG.toString('base64')}); }
      catch (e) { paused.push('fail '+e.message); try { await cdp.send('Fetch.failRequest', {requestId:ev.requestId, errorReason:'Failed'}); } catch (e2) {} }
    });
    const cache = await p.evaluate(async () => {
      const img = src => new Promise(res => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => res('load'); im.onerror = () => res('err'); im.src = src; });
      const badSt = await img('https://covers.openlibrary.org/b/id/nocache500-M.jpg');
      const goodSt = await img('https://covers.openlibrary.org/b/id/okcache777-M.jpg');
      await new Promise(r => setTimeout(r, 400));
      const c = await caches.open('ma-bibliotheque-covers-v2');
      const entries = [];
      for (const req of await c.keys()) { if (!/nocache500|okcache777/.test(req.url)) continue; const res = await c.match(req); entries.push({url:req.url.slice(-24), status:res && res.status, type:res && res.type}); }
      return {badSt, goodSt, entries};
    });
    try { await cdp.detach(); } catch (e) {}
    ok(!cache.entries.some(e => /nocache500/.test(e.url)) && cache.entries.some(e => /okcache777/.test(e.url) && e.status === 200) && paused.some(x => x.startsWith('500')), 'réponse 500 non mise en cache, réponse ok mise en cache', {cache, paused});
    ok(p.errs.length === 0, 'cache SW : aucune erreur JS', p.errs); await ctx.close(); }

  // ---------- 7. Lot 2 v4.6 : tomes, synchro, bilan, filtres, conflit ----------
  out.push('7. Lot 2 v4.6 (407 px)');
  { const ctx = await br.createBrowserContext(), p = await page(ctx);
    await p.setViewport({width:407, height:900, isMobile:true, hasTouch:true, deviceScaleFactor:1});
    const now = Date.now();
    const bk = (o) => Object.assign({lib:'l1', type:'Livre', format:'papier', title:'', author:'Auteur', series:'', volume:null, isbn:'', cover:'', genre:'Roman', status:'possede', read:false, dateRead:'', rating:0, notes:'', summary:'', addedAt:now, updatedAt:now}, o);
    const db = {version:3, books:[
      bk({id:'s1', type:'Manga', series:'Saga Manquante', volume:1, title:'Saga Manquante 1'}),
      bk({id:'s3', type:'Manga', series:'Saga Manquante', volume:3, title:'Saga Manquante 3'}),
      bk({id:'a1', title:'Alpha unique côté un', author:'Un'}),
      bk({id:'b1', lib:'l2', title:'Alpha unique côté deux', author:'Deux'}),
      bk({id:'r1', title:'Lecture en cours', reading:{since:'2026-01-02', page:4, at:now}, read:false}),
      bk({id:'y1', title:'Lu en 2025', read:true, dateRead:'2025-06-01'})
    ], series:{}, goals:{monthly:5, yearly:400, updatedAt:1}, libs:{l1:{name:'Bibliothèque 1', nameAt:1}, l2:{name:'Bibliothèque 2', nameAt:1}}, tomb:{b:{}}, mergeLog:[]};
    await seed(p, db);
    await p.evaluate(() => { saveSyncCfg({token:'ghp_testtokenxxxx', gistId:'abc', lastSync:Date.UTC(2026,0,15,14,5), auto:false}); syncPhase='ok'; renderDot(); });
    const line = await p.evaluate(() => { const el=document.getElementById('syncLine'), h=document.getElementById('hTitle').getBoundingClientRect(), r=el.getBoundingClientRect(); return {t:el.textContent, w:r.width, below:r.top>=h.bottom-2, hidden:el.hidden, dis:el.disabled}; });
    ok(/^À jour · \d{2} h \d{2}$/.test(line.t) && line.w>80 && line.below && !line.hidden, 'ligne de synchro lisible sous le titre', line);
    await p.setOfflineMode(true); await p.evaluate(() => renderDot());
    const off = await p.evaluate(() => document.getElementById('syncLine').textContent);
    ok(/^Hors ligne · \d{2} h \d{2}$/.test(off), 'hors ligne : heure lisible', off);
    await p.setOfflineMode(false);
    await p.evaluate(() => { syncPhase='err'; renderDot(); window.syncNow=async()=>{ window.__retry=1; syncPhase='ok'; renderDot(); return true; }; });
    const err = await p.evaluate(() => { const el=document.getElementById('syncLine'); return {t:el.textContent, dis:el.disabled}; });
    ok(err.t==='Erreur · réessayer' && err.dis===false, 'erreur cliquable pour réessayer', err);
    await p.click('#syncLine'); await W(200);
    ok(await p.evaluate(()=>window.__retry===1 && document.getElementById('syncLine').textContent.startsWith('À jour')), 'clic sur « réessayer » relance la synchro');

    await p.evaluate(() => { window.__UI_NOW='2026-01-15T12:00:00'; show('home'); });
    await W(300);
    const ban = await p.evaluate(() => { const el=document.getElementById('bilanBanner'); return el?el.textContent:''; });
    ok(/Bilan 2025 · 1 lecture/.test(ban) && !/retard/.test(ban), 'janvier : bandeau Bilan 2025', ban);
    await p.click('#bilanClose'); await W(100);
    const closed = await p.evaluate(() => ({gone:!document.getElementById('bilanBanner'), bilan:localState().bilan, inDb:!!JSON.parse(localStorage.getItem('maBibliotheque.v1')).bilan, key:localStorage.getItem('maBibliotheque.local')&&!localStorage.getItem('maBibliotheque.v1.sync')?.includes('bilan')}));
    ok(closed.gone && closed.bilan===2025 && !closed.inDb, 'fermeture du bilan mémorisée hors données', closed);
    await p.evaluate(() => { window.__UI_NOW='2026-12-20T12:00:00'; DB.books.forEach(b=>{ if(b.read && b.dateRead && b.dateRead.startsWith('2026')) b.dateRead='2020-01-01'; }); renderHome(); });
    const dec = await p.evaluate(() => { const el=document.getElementById('yearPace'); const c=getComputedStyle(el).color; return {t:el.textContent, c}; });
    ok(/^\d+ lectures?$/.test(dec.t.trim()) && !/retard/i.test(dec.t) && dec.c!=='rgb(240, 182, 90)', 'décembre : formulation sans « retard » ni orange', dec);
    await p.evaluate(() => { window.__UI_NOW='2026-06-15T12:00:00'; renderHome(); });
    const juin = await p.evaluate(() => document.getElementById('yearPace').textContent);
    ok(/en retard de \d+/.test(juin), 'juin : « en retard » conservé', juin);

    await p.evaluate(() => show('lib')); await W(250);
    const pills = await p.evaluate(() => { const box=document.querySelector('#libBar .chips').getBoundingClientRect(); const els=[...document.querySelectorAll('#libBar .chips .pill')];
      const tops=[...new Set(els.map(el=>Math.round(el.getBoundingClientRect().top)))];
      const clipped=els.filter(el=>{ const r=el.getBoundingClientRect(); return r.left<box.left-1||r.right>box.right+1||r.width<8; }).map(el=>el.id||el.textContent.trim());
      const labels=els.map(el=>el.options?el.options[el.selectedIndex].text.trim():el.textContent.trim());
      return {tops:tops.length, clipped, labels, box:Math.round(box.width)}; });
    ok(pills.labels.includes('Statut') && pills.labels.includes('Série') && pills.labels.includes('Effacer') && pills.labels.includes('En cours') && pills.tops>=2 && pills.clipped.length===0, 'pastilles sur deux lignes, aucune tronquée', pills);
    await p.click('#fReading'); await W(200);
    const enc = await p.evaluate(() => ({on:document.getElementById('fReading').classList.contains('set'), ids:[...document.querySelectorAll('#libList .bk')].map(el=>el.dataset.id), all:libFiltered().every(b=>!!b.reading)}));
    ok(enc.on && enc.all && enc.ids.includes('r1') && !enc.ids.includes('a1'), 'pastille En cours filtre les lectures', enc);
    await p.evaluate(() => { setReadingFilter(false); document.getElementById('q').value='alpha unique'; renderLib(); });
    await W(150);
    const cross = await p.evaluate(() => ({n:document.querySelectorAll('#libList .bk').length, pill:(document.querySelector('#libList [data-xlib="1"] .libfrom')||{}).textContent||'', ids:[...document.querySelectorAll('#libList .bk')].map(el=>el.dataset.id)}));
    ok(cross.ids.includes('a1') && cross.ids.includes('b1') && cross.pill==='Bibliothèque 2', 'recherche : l’autre bibliothèque avec pastille', cross);
    await p.click('#libList [data-xlib="1"] .cv'); await W(700);
    const opened = await p.evaluate(() => ({lib:curLib, open:document.body.classList.contains('detail-open'), t:document.getElementById('dTitle').textContent}));
    ok(opened.lib==='l2' && opened.open && /côté deux/.test(opened.t), 'ouvrir un résultat bascule vers sa bibliothèque', opened);
    await p.keyboard.press('Escape'); await W(400);

    await p.evaluate(() => new Promise(res => { document.getElementById('q').value=''; setLib('l1', {quiet:true, then:()=>{ show('series'); res(); }}); })); await W(400);
    const miss = await p.evaluate(() => { const a=document.querySelector('.vol.miss'), b=document.querySelector('.missc'); const rgb=el=>el?getComputedStyle(el).color:''; return {n:document.querySelectorAll('.vol.miss').length, vol:rgb(a), txt:rgb(b), label:a?a.getAttribute('aria-label'):''}; });
    ok(miss.n>=1 && miss.vol==='rgb(154, 166, 198)' && miss.txt==='rgb(154, 166, 198)' && /envies/.test(miss.label||''), 'tomes manquants en #9aa6c6, ajout en 1 tap annoncé', miss);
    await p.click('.vol.miss'); await W(250);
    const added = await p.evaluate(() => { const b=DB.books.find(x=>x.status==='envie' && x.volume===2); const toast=document.getElementById('toast'); return {ok:!!b && b.series==='Saga Manquante', toast:toast.textContent, btn:!!toast.querySelector('.tact')}; });
    ok(added.ok && /envies/.test(added.toast) && added.btn, 'tome manquant ajouté aux envies, toast Annuler', added);
    await p.evaluate(() => document.querySelector('#toast .tact').click()); await W(250);
    const undone = await p.evaluate(() => !DB.books.some(x=>x.status==='envie' && x.volume===2 && !DB.tomb.b[x.id]));
    ok(undone, 'Annuler retire le tome ajouté');
    ok(p.errs.length===0, 'lot 2 UI : aucune erreur JS', p.errs); await ctx.close(); }

  { const GHS = require('./fakegh')(); const ctxA = await br.createBrowserContext(), ctxB = await br.createBrowserContext();
    const A = await page(ctxA, GHS), B = await page(ctxB, GHS);
    await A.setViewport({width:407, height:900, isMobile:true, hasTouch:true});
    const base = {version:3, books:[{id:'fx5', lib:'l1', type:'Livre', format:'papier', title:'Roman partagé', author:'A', series:'', volume:null, isbn:'', cover:'', genre:'', status:'possede', read:false, dateRead:'', rating:0, notes:'commune', summary:'', addedAt:1, updatedAt:1000}], series:{}, goals:{monthly:2, yearly:24, updatedAt:1}, libs:{l1:{name:'Bibliothèque 1', nameAt:1}, l2:{name:'Bibliothèque 2', nameAt:1}}, tomb:{b:{}}, mergeLog:[]};
    await seed(A, base); await seed(B, JSON.parse(JSON.stringify(base)));
    for (const x of [A, B]) await x.evaluate(() => saveSyncCfg({token:'ghp_test', gistId:'', lastSync:0, auto:false}));
    ok(await A.evaluate(() => syncNow({silent:true})), 'conflit : A crée le gist');
    ok(await B.evaluate(() => syncNow({silent:true})), 'conflit : B récupère la fiche');
    await A.evaluate(() => { const b=getBook('fx5'); b.notes='note locale A'; b.updatedAt=Date.now(); save(); });
    await B.evaluate(() => { const b=getBook('fx5'); b.notes='note distante B'; b.updatedAt=Date.now()+60000; save(); });
    ok(await B.evaluate(() => syncNow({silent:true})), 'conflit : B envoie la note la plus récente');
    ok(await A.evaluate(() => syncNow({silent:true})), 'conflit : A synchronise et perd sa note');
    const seen = await A.evaluate(() => { openDetail(getBook('fx5')); const box=document.getElementById('dConflictBox'); const db=JSON.parse(localStorage.getItem('maBibliotheque.v1')); const loc=localStorage.getItem('maBibliotheque.local')||'';
      return {note:getBook('fx5').notes, box:box?box.textContent:'', local:loc.includes('note locale A'), inDb:JSON.stringify(db).includes('note locale A'), conflicts:!!db.conflicts}; });
    ok(seen.note==='note distante B' && /note locale A/.test(seen.box) && seen.local && !seen.inDb && !seen.conflicts && /C.est noté/.test(seen.box), 'encart local en lecture seule, hors gist/données', seen);
    const gist = JSON.stringify(GHS.GIST&&GHS.GIST.files||{});
    ok(!gist.includes('note locale A') && gist.includes('note distante B'), 'le gist ne contient pas la valeur écartée');
    await A.evaluate(() => { const b=document.getElementById('dConflictOk'); b.scrollIntoView({block:'center'}); b.click(); }); await W(200);
    const gone = await A.evaluate(() => !document.getElementById('dConflictBox') && !(localState().conflicts&&localState().conflicts.fx5));
    ok(gone, '« C’est noté » retire l’encart');
    ok(A.errs.length+B.errs.length===0, 'conflit : aucune erreur JS', [A.errs, B.errs]);
    await ctxA.close(); await ctxB.close(); }

  await br.close(); server.close();
  console.log(out.join('\n')); console.log(`\n${pass} réussis, ${fail} échoués`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
