// Verifica os protótipos da legenda flutuante numa janela Picture-in-Picture REAL (Chromium com tela).
// Para cada protótipo: abre a PiP, passa por 5 tamanhos e 8 estados, tira foto e confere que
// (1) nenhum controle ou texto sai da janela, (2) a letra é Archivo/Inter (nada serifado),
// (3) contraste e rótulos passam no axe, (4) os atalhos funcionam, (5) o cartão da palavra salva,
// e (6) o painel de reserva (sem a API) aparece, muda de tamanho e arrasta.
// Uso: node docs/prototipos/legenda-pip-src/verificar.mjs [a b c]
// Saída: fotos escolhidas em docs/prototipos/legenda-pip-shots/ e todas em /tmp/legenda-pip-fotos/.
import { copyFileSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const aqui = dirname(fileURLToPath(import.meta.url));
const repo = join(aqui, '..', '..', '..');
const { chromium } = await import(pathToFileURL(join(repo, 'node_modules', 'playwright', 'index.mjs')).href);
const AXE = join(repo, 'node_modules', 'axe-core', 'axe.min.js');
const SHOTS = join(aqui, '..', 'legenda-pip-shots');
const TODAS = '/tmp/legenda-pip-fotos';
mkdirSync(SHOTS, { recursive: true });
mkdirSync(TODAS, { recursive: true });

const TAMANHOS = [[240, 120], [360, 200], [480, 270], [800, 450], [320, 560]];
const ESTADOS = ['parada', 'permissao', 'ouvindo', 'aoVivo', 'pausada', 'erroPermissao', 'erroSemAudio', 'semConexao'];
const CENARIOS = ['chamada', 'filme', 'jogo', 'aula'];
const BARRA_DA_JANELA = 34; // altura da barra de título da PiP no macOS (outer − inner)

const ids = process.argv.slice(2).length ? process.argv.slice(2) : ['a', 'b', 'c'];
const relatorio = {};

// Roda dentro do documento da PiP (ou da página, com a raiz no painel).
function conferir() {
  const raiz = document.querySelector('.fx-raiz');
  const caixa = raiz.getBoundingClientRect();
  const probs = [];
  const visivel = (el) => {
    if (!el.getClientRects().length) return false;
    for (let e = el; e && e !== document.documentElement; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) < 0.05) return false;
    }
    return true;
  };
  // Dentro de algo que rola (ou da faixa que rola de propósito), sair da área visível é esperado.
  const dentroDeRolagem = (el) => {
    for (let e = el.parentElement; e && e !== raiz; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (/(auto|scroll)/.test(cs.overflowY + cs.overflowX) || e.dataset.rola !== undefined) return true;
    }
    return false;
  };
  const nome = (el) => (el.getAttribute('aria-label') || el.textContent || el.className).trim().slice(0, 40);
  for (const el of raiz.querySelectorAll('button, [role=status], .fx-cartaz-titulo, .fx-cartaz-texto, select, input')) {
    if (!visivel(el) || dentroDeRolagem(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.left < caixa.left - 1 || r.top < caixa.top - 1 || r.right > caixa.right + 1 || r.bottom > caixa.bottom + 1)
      probs.push(`fora da janela: ${nome(el)} [${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)}]`);
    if (el.tagName === 'BUTTON' && (r.width < 24 || r.height < 24)) probs.push(`alvo pequeno (<24px): ${nome(el)}`);
    // Texto cortado no próprio elemento (sem rolagem e sem reticências de propósito).
    const cs = getComputedStyle(el);
    if (el.scrollWidth > el.clientWidth + 2 && cs.overflowX === 'hidden' && cs.textOverflow !== 'ellipsis') probs.push(`texto cortado: ${nome(el)}`);
  }
  const fontes = new Set();
  for (const el of raiz.querySelectorAll('*')) {
    if (!el.childNodes.length || ![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    if (!visivel(el)) continue;
    fontes.add(getComputedStyle(el).fontFamily.split(',')[0].replace(/["']/g, '').trim());
  }
  const ruins = [...fontes].filter((f) => !['Archivo', 'Inter'].includes(f));
  if (ruins.length) probs.push(`fonte inesperada: ${ruins.join(', ')}`);
  if (!document.fonts.check('600 16px Archivo') || !document.fonts.check('16px Inter')) probs.push('fontes do Frasy não carregadas');
  return { probs, w: innerWidth, h: innerHeight };
}

async function axe(alvo) {
  if (!(await alvo.evaluate(() => !!window.axe))) await alvo.addScriptTag({ path: AXE });
  return alvo.evaluate(async () => {
    const r = await window.axe.run({ include: [['.fx-raiz']] }, {
      runOnly: ['color-contrast', 'button-name', 'aria-allowed-attr', 'aria-required-attr', 'aria-valid-attr-value', 'nested-interactive', 'aria-dialog-name', 'label'],
    });
    return r.violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ') + (n.any[0]?.data?.contrastRatio ? ` (${n.any[0].data.contrastRatio})` : '')).join(' | ')}`);
  });
}

async function forcar(pagina, estado, cenario = 'chamada') {
  await pagina.evaluate(([e, c]) => {
    const f = window.__frasy;
    if (f.motor.cenarioId !== c) document.querySelector(`[name=cenario][value=${c}]`).click();
    f.motor.forcar(e);
  }, [estado, cenario]);
  await pagina.waitForTimeout(estado === 'aoVivo' || estado === 'semConexao' ? 450 : 260);
  await pagina.evaluate(() => window.__frasy.motor.congelar(true));
  await pagina.waitForTimeout(120);
}

for (const id of ids) {
  const rel = { problemas: [], axe: [], teclado: [], fotos: 0 };
  relatorio[id] = rel;
  const url = pathToFileURL(join(aqui, '..', `legenda-pip-${id}.html`)).href;
  // Sem --window-size: essa opção também muda o tamanho inicial da PiP.
  const nav = await chromium.launch({ headless: false });
  const ctx = await nav.newContext({ viewport: null });
  const pg = await ctx.newPage();
  pg.on('pageerror', (e) => rel.problemas.push(`erro JS: ${e.message}`));
  pg.on('console', (m) => m.type() === 'error' && rel.problemas.push(`console: ${m.text()}`));
  await pg.goto(url);
  await pg.evaluate(() => document.fonts.ready);

  const espera = ctx.waitForEvent('page');
  await pg.click('#pg-abrir');
  const pip = await espera;
  pip.on('pageerror', (e) => rel.problemas.push(`erro JS na PiP: ${e.message}`));
  await pip.waitForTimeout(300);

  const foto = async (nome) => {
    await pip.screenshot({ path: join(TODAS, `${id}-${nome}.png`) });
    rel.fotos++;
  };
  const checar = async (rotulo, comAxe) => {
    const c = await pip.evaluate(conferir);
    c.probs.forEach((p) => rel.problemas.push(`${rotulo}: ${p}`));
    if (comAxe) (await axe(pip)).forEach((v) => rel.axe.push(`${rotulo}: ${v}`));
    return c;
  };

  for (const tema of ['escuro', 'claro']) {
    await pg.evaluate((t) => window.__frasy.definir('tema', t), tema);
    for (const [w, h] of TAMANHOS) {
      await pg.evaluate(([w, h]) => window.__frasy.janela().resizeTo(w, h), [w, h + BARRA_DA_JANELA]);
      await pip.waitForTimeout(350);
      const estados = tema === 'escuro' ? ESTADOS : ['parada', 'aoVivo', 'erroSemAudio', 'semConexao'];
      for (const e of estados) {
        await forcar(pg, e);
        const c = await checar(`${tema} ${w}x${h} ${e}`, true);
        if (Math.abs(c.w - w) > 2 || Math.abs(c.h - h) > 2) rel.problemas.push(`tamanho da PiP ${c.w}x${c.h} ≠ ${w}x${h}`);
        await foto(`${tema}-${w}x${h}-${e}`);
      }
      if (tema === 'escuro') {
        for (const cen of CENARIOS.slice(1)) {
          await forcar(pg, 'aoVivo', cen);
          await checar(`${w}x${h} ${cen}`, false);
          await foto(`${tema}-${w}x${h}-aoVivo-${cen}`);
        }
        await forcar(pg, 'aoVivo', 'chamada');
      }
    }
  }
  await pg.evaluate(() => window.__frasy.definir('tema', 'escuro'));

  // Letra grande na menor janela: nada pode sair.
  await pg.evaluate(() => window.__frasy.janela().resizeTo(240, 120 + 34));
  await pip.waitForTimeout(300);
  for (const e of ['parada', 'aoVivo', 'erroPermissao']) {
    await pg.evaluate(() => window.__frasy.definir('escala', 1.5));
    await forcar(pg, e);
    await checar(`240x120 letra 150% ${e}`, false);
    await foto(`escuro-240x120-letra150-${e}`);
  }
  await pg.evaluate(() => window.__frasy.definir('escala', 1));

  // Teclado e ações, na PiP de 480×270.
  await pg.evaluate(() => window.__frasy.janela().resizeTo(480, 270 + 34));
  await pip.waitForTimeout(300);
  await forcar(pg, 'aoVivo');
  await pg.evaluate(() => window.__frasy.motor.congelar(false));
  const estado = () => pg.evaluate(() => window.__frasy.motor.estado);
  await pip.locator('body').click({ position: { x: 5, y: 120 } }).catch(() => {});
  await pip.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
  await pip.keyboard.press('Space');
  rel.teclado.push(`Espaço → ${await estado()}`);
  await pip.keyboard.press('Space');
  rel.teclado.push(`Espaço de novo → ${await estado()}`);
  await pip.keyboard.press('t');
  rel.teclado.push(`T → mostrar ${await pg.evaluate(() => window.__frasy.ajustes.mostrar)}`);
  await pip.keyboard.press('t');
  await pip.keyboard.press('t');
  await pip.keyboard.press('+');
  rel.teclado.push(`+ → letra ${await pg.evaluate(() => window.__frasy.ajustes.escala)}`);
  await pip.keyboard.press('-');
  await pg.evaluate(() => window.__frasy.motor.congelar(true));
  await pip.keyboard.press('ArrowLeft');
  await pip.waitForTimeout(250);
  rel.teclado.push(`← → revendo: ${await pip.evaluate(() => document.querySelector('.fx-raiz').hasAttribute('data-revendo'))}`);
  await checar('rever', true);
  await foto('escuro-480x270-rever');
  await pip.keyboard.press('Escape');
  rel.teclado.push(`Esc → revendo: ${await pip.evaluate(() => document.querySelector('.fx-raiz').hasAttribute('data-revendo'))}`);
  await pip.keyboard.press('s');
  rel.teclado.push(`S → salvos ${await pg.evaluate(() => window.__frasy.motor.salvos.length)}`);
  // Tab percorre os controles com foco visível.
  await pip.keyboard.press('Tab');
  await pip.keyboard.press('Tab');
  await pip.waitForTimeout(150);
  rel.teclado.push(`Tab → foco em: ${await pip.evaluate(() => (document.activeElement.getAttribute('aria-label') || document.activeElement.textContent || document.activeElement.tagName).trim().slice(0, 30))}`);
  await foto('escuro-480x270-foco');

  // Palavra nova: tocar, ver o significado, salvar.
  for (const [w, h] of [[240, 120], [480, 270]]) {
    await pg.evaluate(([w, h]) => window.__frasy.janela().resizeTo(w, h), [w, h + 34]);
    await pip.waitForTimeout(300);
    await forcar(pg, 'aoVivo');
    // A última palavra nova que dá para tocar de verdade (nada por cima dela).
    const n = await pip.evaluate(() => {
      const todas = [...document.querySelectorAll('.fx-nova, .c-chip')];
      todas.forEach((b, i) => (b.dataset.i = i));
      const ok = todas.filter((b) => { const r = b.getBoundingClientRect(); return r.width && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === b; });
      return ok.length ? ok[ok.length - 1].dataset.i : null;
    });
    const nova = pip.locator(`[data-i="${n}"]`);
    if (n != null) {
      await nova.click();
      await pip.waitForTimeout(250);
      await checar(`${w}x${h} palavra`, true);
      await foto(`escuro-${w}x${h}-palavra`);
      await pip.locator('[data-acao="salvar-palavra"]').click();
      rel.teclado.push(`palavra salva (${w}x${h}): ${await pg.evaluate(() => window.__frasy.motor.salvos.filter((s) => s.tipo === 'palavra').length)}`);
      await pip.keyboard.press('Escape');
    } else rel.problemas.push(`${w}x${h}: nenhuma palavra nova visível para tocar`);
  }
  // Menu de ajustes na menor janela.
  await pg.evaluate(() => window.__frasy.janela().resizeTo(240, 120 + 34));
  await pip.waitForTimeout(300);
  await forcar(pg, 'aoVivo');
  await pip.locator('[data-acao="menu"]:visible').first().click({ force: true });
  await pip.waitForTimeout(250);
  await checar('240x120 menu', true);
  await foto('escuro-240x120-menu');
  await pip.keyboard.press('Escape');

  // Extra do conceito (B: ideias de resposta; C: forma coluna etc.)
  const extra = await pg.evaluate(() => (window.__frasyExtras ? Object.keys(window.__frasyExtras) : []));
  for (const k of extra) {
    const [w, h] = await pg.evaluate((k) => window.__frasyExtras[k].tamanho, k);
    await pg.evaluate(([w, h]) => window.__frasy.janela().resizeTo(w, h), [w, h + 34]);
    await pip.waitForTimeout(300);
    await pg.evaluate((k) => window.__frasyExtras[k].preparar(), k);
    await pip.waitForTimeout(400);
    await checar(`extra ${k}`, true);
    await foto(`extra-${k}`);
  }

  // Volta para a página quando a janela fecha.
  await pg.evaluate(() => window.__frasy.janela().close());
  await pg.waitForTimeout(300);
  rel.teclado.push(`fechar a PiP → legenda de volta na página: ${await pg.evaluate(() => !!document.querySelector('#doca .fx-raiz'))}`);
  await nav.close();

  // ---------- Reserva: sem a API (como Safari e Firefox) ----------
  const nav2 = await chromium.launch({ headless: false });
  const ctx2 = await nav2.newContext({ viewport: { width: 1360, height: 900 }, reducedMotion: 'reduce' });
  await ctx2.addInitScript(() => { delete window.documentPictureInPicture; });
  const p2 = await ctx2.newPage();
  p2.on('pageerror', (e) => rel.problemas.push(`erro JS (painel): ${e.message}`));
  await p2.goto(url);
  await p2.evaluate(() => document.fonts.ready);
  rel.teclado.push(`painel: aviso sem PiP visível ${await p2.isVisible('#pg-sem-pip')}, botão desativado ${await p2.isDisabled('#pg-abrir')}`);
  for (const [w, h] of [[240, 120], [360, 200], [480, 270], [320, 520]]) {
    await p2.evaluate(([w, h]) => window.__frasy.tamanhoDoPainel(w, h), [w, h]);
    await forcar(p2, 'aoVivo');
    const c = await p2.evaluate(conferir);
    c.probs.forEach((p) => rel.problemas.push(`painel ${w}x${h}: ${p}`));
    // A legenda tem de ocupar o painel inteiro (e não ficar escondida atrás de outra coisa).
    const enc = await p2.evaluate(() => {
      const r = document.querySelector('#doca .fx-raiz')?.getBoundingClientRect();
      const d = document.querySelector('#doca').getBoundingClientRect();
      return r && Math.abs(r.top - d.top) < 2 && Math.abs(r.height - d.height) < 2;
    });
    if (!enc) rel.problemas.push(`painel ${w}x${h}: a legenda não ocupa o painel`);
    await p2.locator('#painel').screenshot({ path: join(TODAS, `${id}-painel-${w}x${h}.png`) });
    rel.fotos++;
  }
  await p2.evaluate(() => window.__frasy.tamanhoDoPainel(480, 270));
  await p2.evaluate(() => window.__frasy.definir('translucido', true));
  await forcar(p2, 'aoVivo', 'filme');
  (await axe(p2)).forEach((v) => rel.axe.push(`painel translúcido: ${v}`));
  await p2.screenshot({ path: join(TODAS, `${id}-painel-translucido.png`) });
  const antes = await p2.locator('#painel').boundingBox();
  const alca = await p2.locator('#painel-alca').boundingBox();
  await p2.mouse.move(alca.x + 80, alca.y + 10);
  await p2.mouse.down();
  await p2.mouse.move(alca.x + 280, alca.y - 140, { steps: 8 });
  await p2.mouse.up();
  const depois = await p2.locator('#painel').boundingBox();
  rel.teclado.push(`painel arrastado: Δx=${Math.round(depois.x - antes.x)} Δy=${Math.round(depois.y - antes.y)}`);
  const anim = await p2.evaluate(() => getComputedStyle(document.querySelector('.fx-pulso, .c-cursor, .a-cursor')).animationDuration);
  rel.teclado.push(`movimento reduzido: animação do pulso ${anim}`);
  await nav2.close();

  // ---------- Quadro com todas as fotos (para conferir de olho) ----------
  const fotos = readdirSync(TODAS).filter((f) => f.startsWith(id + '-') && f.endsWith('.png')).sort();
  const html = `<!doctype html><meta charset=utf-8><style>body{margin:0;padding:16px;background:#888;font:12px system-ui;display:flex;flex-wrap:wrap;gap:12px;align-items:flex-start}figure{margin:0;background:#fff;padding:6px;border-radius:6px}img{display:block;zoom:.5;outline:1px solid #000}figcaption{margin-top:4px}</style>${fotos.map((f) => `<figure><img src="${pathToFileURL(join(TODAS, f)).href}"><figcaption>${f}</figcaption></figure>`).join('')}`;
  writeFileSync(join(TODAS, `${id}-quadro.html`), html);
  const nav3 = await chromium.launch();
  const p3 = await nav3.newPage({ viewport: { width: 1800, height: 1000 } });
  await p3.goto(pathToFileURL(join(TODAS, `${id}-quadro.html`)).href);
  await p3.waitForTimeout(500);
  await p3.screenshot({ path: join(TODAS, `quadro-${id}.png`), fullPage: true });
  await nav3.close();

  // Fotos que vão para o repositório (as da página índice).
  const escolhidas = [
    'escuro-240x120-aoVivo', 'escuro-360x200-aoVivo', 'escuro-480x270-aoVivo', 'escuro-800x450-aoVivo', 'escuro-320x560-aoVivo',
    'escuro-240x120-parada', 'escuro-360x200-erroSemAudio', 'escuro-480x270-semConexao', 'escuro-480x270-pausada',
    'escuro-480x270-aoVivo-filme', 'escuro-240x120-aoVivo-jogo', 'escuro-480x270-aoVivo-aula',
    'claro-480x270-aoVivo', 'escuro-480x270-palavra', 'escuro-480x270-rever', 'painel-360x200',
    ...extra.map((k) => `extra-${k}`),
  ];
  for (const n of escolhidas) if (existsSync(join(TODAS, `${id}-${n}.png`))) copyFileSync(join(TODAS, `${id}-${n}.png`), join(SHOTS, `${id}-${n}.png`));
}

writeFileSync(join(TODAS, 'relatorio.json'), JSON.stringify(relatorio, null, 2));
for (const [id, r] of Object.entries(relatorio)) {
  console.log(`\n=== ${id}: ${r.fotos} fotos, ${r.problemas.length} problemas, ${r.axe.length} achados do axe`);
  [...new Set(r.problemas)].slice(0, 40).forEach((p) => console.log('  ✗', p));
  [...new Set(r.axe)].slice(0, 25).forEach((p) => console.log('  axe', p));
  r.teclado.forEach((t) => console.log('  ·', t));
}
