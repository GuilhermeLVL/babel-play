// CASCA DOS PROTÓTIPOS DA LEGENDA FLUTUANTE (comum a A, B e C).
// Cuida de tudo o que não é o desenho da legenda: a página de demonstração, a janela flutuante
// REAL (Document Picture-in-Picture), o painel arrastável de reserva (Safari/Firefox), os atalhos,
// os ajustes (tema, letra, translúcido), o aviso para leitor de tela e as peças comuns
// (cartaz de estado, cartão da palavra, menu). O conceito (a.js, b.js, c.js) só desenha.

(function () {
  'use strict';

  // ---------- Peças pequenas ----------
  const ICONES = {
    play: '<path d="M6 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L7.5 3.64A1 1 0 0 0 6 4.5Z"/>',
    pausa: '<rect x="14" y="4" width="4.5" height="16" rx="1"/><rect x="5.5" y="4" width="4.5" height="16" rx="1"/>',
    rever: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
    salvar: '<path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/><line x1="12" x2="12" y1="7" y2="13"/><line x1="15" x2="9" y1="10" y2="10"/>',
    salvo: '<path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/><path d="m9 10 2 2 4-4"/>',
    fechar: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    mais: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
    parar: '<rect width="14" height="14" x="5" y="5" rx="2"/>',
    ondas: '<path d="M2 10v3"/><path d="M6 6v11"/><path d="M10 3v18"/><path d="M14 8v7"/><path d="M18 5v13"/><path d="M22 10v3"/>',
    alerta: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
    semRede: '<path d="M12 20h.01"/><path d="M8.5 16.429a5 5 0 0 1 7 0"/><path d="M5 12.859a10 10 0 0 1 5.17-2.69"/><path d="M19 12.859a10 10 0 0 0-2.007-1.523"/><path d="M2 8.82a15 15 0 0 1 4.177-2.643"/><path d="M22 8.82a15 15 0 0 0-11.288-3.764"/><path d="m2 2 20 20"/>',
    idiomas: '<path d="m5 8 6 6"/><path d="m4 14 6-6 2-3"/><path d="M2 5h12"/><path d="M7 2h1"/><path d="m22 22-5-10-5 10"/><path d="M14 18h6"/>',
    descer: '<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>',
    copiar: '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
    ok: '<path d="M20 6 9 17l-5-5"/>',
    balao: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
    carregando: '<path d="M21 12a9 9 0 1 1-6.219-8.56"/>',
    lista: '<path d="M3 5h.01"/><path d="M3 12h.01"/><path d="M3 19h.01"/><path d="M8 5h13"/><path d="M8 12h13"/><path d="M8 19h13"/>',
    anterior: '<path d="m15 18-6-6 6-6"/>',
    proxima: '<path d="m9 18 6-6-6-6"/>',
    mic: '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><path d="M12 19v3"/>',
  };
  const icone = (nome) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONES[nome] || ''}</svg>`;

  // h('button.fx-btn', {onclick, 'aria-label': ...}, filhos...) — filhos podem ser texto, nó ou {html}.
  function h(seletor, attrs, ...filhos) {
    const [tag, ...classes] = seletor.split('.');
    const el = document.createElement(tag || 'div');
    if (classes.length) el.className = classes.join(' ');
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const f of filhos.flat()) {
      if (f == null || f === false) continue;
      el.append(typeof f === 'string' || typeof f === 'number' ? document.createTextNode(String(f)) : f);
    }
    return el;
  }
  const btnIcone = (nome, rotulo, onclick, extra = {}) =>
    h('button.fx-btn.fx-btn--icone', { type: 'button', 'aria-label': rotulo, title: rotulo, onclick, html: icone(nome), ...extra });

  const ATALHOS = [
    ['Espaço', 'Pausar ou continuar'],
    ['←', 'Rever a última frase'],
    ['S', 'Salvar a frase'],
    ['T', 'Original, tradução ou as duas'],
    ['+  −', 'Tamanho da letra'],
    ['Esc', 'Fechar o que estiver aberto'],
  ];
  const ESCALAS = [0.85, 1, 1.15, 1.3, 1.5, 1.75];
  const MOSTRAR = [
    ['original', 'Original'],
    ['traducao', 'Tradução'],
    ['ambas', 'As duas'],
  ];

  // ---------- Estado da casca ----------
  const conceito = window.FrasyConceito;
  const motor = window.FrasySim.criarMotor();
  const ajustes = {
    tema: conceito.temaInicial || 'escuro',
    escala: 1,
    translucido: false,
    mostrar: 'ambas',
    modo: conceito.modoInicial || null,
  };
  let pipJanela = null;
  const raiz = h('div.fx-raiz', { 'data-conceito': conceito.id, lang: 'pt-BR' });
  const anunciador = h('div.fx-so-leitor', { 'aria-live': 'polite', 'aria-atomic': 'true' });
  let api = null;

  function aplicarAjustes() {
    raiz.dataset.tema = ajustes.tema;
    raiz.style.setProperty('--escala', ajustes.escala);
    if (ajustes.translucido && !pipJanela) raiz.dataset.translucido = '';
    else delete raiz.dataset.translucido;
    raiz.dataset.mostrar = ajustes.mostrar;
    if (ajustes.modo) raiz.dataset.modo = ajustes.modo;
    if (pipJanela) pipJanela.document.documentElement.dataset.tema = ajustes.tema;
  }
  function definir(k, v) {
    ajustes[k] = v;
    aplicarAjustes();
    api && api.render('ajustes');
  }
  function mudarEscala(passo) {
    const i = ESCALAS.indexOf(ajustes.escala);
    const n = ESCALAS[Math.max(0, Math.min(ESCALAS.length - 1, i + passo))];
    definir('escala', n);
    aviso(`Letra em ${Math.round(n * 100)}%`);
  }
  function cicloMostrar() {
    const i = MOSTRAR.findIndex(([k]) => k === ajustes.mostrar);
    const [k, nome] = MOSTRAR[(i + 1) % MOSTRAR.length];
    definir('mostrar', k);
    aviso(`Mostrando: ${nome.toLowerCase()}`);
  }

  let avisoTimer = null;
  function aviso(texto) {
    raiz.querySelectorAll('.fx-aviso').forEach((e) => e.remove());
    const el = h('div.fx-aviso', { role: 'status' }, texto);
    raiz.append(el);
    clearTimeout(avisoTimer);
    avisoTimer = setTimeout(() => el.remove(), 1800);
  }
  const anunciar = (t) => { anunciador.textContent = ''; setTimeout(() => (anunciador.textContent = t), 30); };

  // ---------- Cartaz comum dos estados sem legenda ----------
  function cartaz() {
    const e = motor.estado;
    if (e === 'ativa' || e === 'pausada') return null;
    let tipo = 'info', titulo, texto, acoes;
    if (e === 'parada') {
      titulo = 'Legenda parada';
      texto = 'Ela aparece aqui quando o Frasy começar a ouvir a aba.';
      acoes = [h('button.fx-btn.fx-btn--cheio', { type: 'button', onclick: () => motor.iniciar(), 'data-acao': 'iniciar', html: icone('play') + '<span>Começar a ouvir</span>' })];
    } else if (e === 'permissao') {
      titulo = 'Escolha a aba com o som';
      texto = 'No pedido do navegador, marque “Compartilhar áudio da aba”.';
      acoes = [
        h('span.fx-btn', { 'aria-hidden': 'true', html: `<span class="fx-girando" style="display:inline-flex">${icone('carregando')}</span>` }),
        h('button.fx-btn.fx-btn--linha', { type: 'button', onclick: () => motor.cancelar() }, 'Cancelar'),
      ];
    } else if (e === 'erro' && motor.erro === 'permissao') {
      tipo = 'erro';
      titulo = 'O Frasy não pode ouvir a aba';
      texto = 'O pedido foi recusado. Tente de novo e clique em “Compartilhar”.';
      acoes = [h('button.fx-btn.fx-btn--cheio', { type: 'button', onclick: () => motor.tentarDeNovo(), 'data-acao': 'iniciar' }, 'Tentar de novo')];
    } else {
      tipo = 'erro';
      titulo = 'Essa aba está sem som';
      texto = 'Marque “Compartilhar áudio da aba” ou escolha a aba onde o vídeo está tocando.';
      acoes = [h('button.fx-btn.fx-btn--cheio', { type: 'button', onclick: () => motor.tentarDeNovo(), 'data-acao': 'iniciar' }, 'Escolher outra aba')];
    }
    return h('div.fx-cartaz', { 'data-tipo': tipo, 'data-estado': e, role: tipo === 'erro' ? 'alert' : 'status' },
      h('p.fx-cartaz-titulo', {}, titulo),
      h('p.fx-cartaz-texto', {}, texto),
      h('div.fx-cartaz-acoes', {}, acoes));
  }

  // ---------- Cartão da palavra ----------
  let folhaAberta = null;
  function abrirPalavra(p, origem) {
    fecharPalavra();
    const desenhar = () => {
      const salva = motor.jaSalvo('palavra', p.termo);
      folhaAberta.replaceChildren(
        h('div.fx-folha-topo', {},
          h('div', { style: { flex: '1', minWidth: '0' } },
            h('div.fx-folha-termo', { id: 'fx-termo' }, p.termo),
            h('p.fx-folha-sig', {}, p.sig)),
          btnIcone('fechar', 'Fechar', fecharPalavra)),
        h('div.fx-folha-acoes', {},
          h('button.fx-btn' + (salva ? '.fx-btn--linha' : '.fx-btn--cheio'), {
            type: 'button', 'data-acao': 'salvar-palavra', disabled: salva,
            html: icone(salva ? 'salvo' : 'salvar') + `<span>${salva ? 'Salva no vocabulário' : 'Salvar palavra'}</span>`,
            onclick: () => { motor.salvar('palavra', p.termo, { sig: p.sig }); aviso('Palavra salva'); desenhar(); api.render('salvo'); },
          })));
    };
    folhaAberta = h('div.fx-folha', { role: 'dialog', 'aria-labelledby': 'fx-termo' });
    folhaAberta._origem = origem;
    raiz.append(folhaAberta);
    desenhar();
    folhaAberta.querySelector('[data-acao]')?.focus();
  }
  function fecharPalavra() {
    if (!folhaAberta) return false;
    const o = folhaAberta._origem;
    folhaAberta.remove();
    folhaAberta = null;
    if (o && o.isConnected) o.focus();
    return true;
  }

  // Pedaços tocáveis de uma fala final (palavras novas viram botão).
  function textoTocavel(fala, el) {
    const ps = motor.pedacos(fala);
    el.replaceChildren(...ps.map((p, i) => {
      if (!p.termo) return document.createTextNode(p.texto);
      const b = h('button.fx-nova', { type: 'button', 'aria-label': `${p.texto}: ver significado` }, p.texto);
      if (motor.jaSalvo('palavra', p.termo)) b.classList.add('fx-salva');
      b.addEventListener('click', (ev) => { ev.stopPropagation(); abrirPalavra(p, b); });
      // A pontuação logo depois do termo vai junto (senão a vírgula pode cair no começo da linha).
      const prox = ps[i + 1];
      const pont = prox && !prox.termo && prox.texto.match(/^[.,!?;:]+/);
      if (!pont) return b;
      prox.texto = prox.texto.slice(pont[0].length);
      return h('span.fx-junto', {}, b, pont[0]);
    }));
  }

  function salvarFrase(fala) {
    if (!fala || !fala.final) return aviso('Espere a frase terminar');
    const nova = motor.salvar('frase', fala.original, { traducao: fala.traducao });
    aviso(nova ? 'Frase salva' : 'Essa frase já está salva');
    api.render('salvo');
  }

  // ---------- Menu de ajustes ----------
  let menuAberto = null;
  function abrirMenu(origem, extras) {
    if (fecharMenu()) return;
    const seg = (chave, opcoes, rotulo) => h('div.fx-seg', { role: 'group', 'aria-label': rotulo },
      opcoes.map(([v, nome]) => h('button.fx-btn', { type: 'button', 'aria-pressed': String(ajustes[chave] === v), onclick: () => { definir(chave, v); redesenhar(); } }, nome)));
    const redesenhar = () => {
      menuAberto.replaceChildren(
        h('div.fx-menu-titulo', {}, h('span', { id: 'fx-menu-t' }, 'Ajustes'), btnIcone('fechar', 'Fechar ajustes', fecharMenu)),
        ...(extras ? extras(redesenhar) : []),
        h('div.fx-menu-linha', {}, h('span', {}, 'Mostrar'), seg('mostrar', MOSTRAR, 'Mostrar')),
        h('div.fx-menu-linha', {}, h('span', {}, `Letra ${Math.round(ajustes.escala * 100)}%`),
          h('div.fx-seg', { role: 'group', 'aria-label': 'Tamanho da letra' },
            h('button.fx-btn', { type: 'button', 'aria-label': 'Diminuir letra', onclick: () => { mudarEscala(-1); redesenhar(); } }, 'A−'),
            h('button.fx-btn', { type: 'button', 'aria-label': 'Aumentar letra', onclick: () => { mudarEscala(1); redesenhar(); } }, 'A+'))),
        h('div.fx-menu-linha', {}, h('span', {}, 'Tema'), seg('tema', [['escuro', 'Escuro'], ['claro', 'Claro']], 'Tema')),
        h('div.fx-menu-linha', {}, h('span', { id: 'fx-transl' }, pipJanela ? 'Translúcido (só no painel)' : 'Fundo translúcido'),
          h('button.fx-btn.fx-btn--linha', { type: 'button', role: 'switch', 'aria-checked': String(ajustes.translucido), 'aria-labelledby': 'fx-transl', disabled: !!pipJanela, onclick: () => { definir('translucido', !ajustes.translucido); redesenhar(); } }, ajustes.translucido ? 'Ligado' : 'Desligado')),
        h('dl.fx-atalhos', { 'aria-label': 'Atalhos de teclado' }, ATALHOS.flatMap(([k, d]) => [h('dt', {}, h('kbd', {}, k)), h('dd', { style: { margin: 0 } }, d)])),
        motor.estado !== 'parada' ? h('div.fx-menu-linha', {}, h('button.fx-btn.fx-btn--linha', { type: 'button', style: { width: '100%' }, onclick: () => { fecharMenu(); motor.parar(); }, html: icone('parar') + '<span>Parar a legenda</span>' })) : null,
      );
    };
    menuAberto = h('div.fx-menu', { role: 'dialog', 'aria-labelledby': 'fx-menu-t' });
    menuAberto._origem = origem;
    raiz.append(menuAberto);
    redesenhar();
    menuAberto.querySelector('button')?.focus();
  }
  function fecharMenu() {
    if (!menuAberto) return false;
    const o = menuAberto._origem;
    menuAberto.remove();
    menuAberto = null;
    if (o && o.isConnected) o.focus();
    return true;
  }

  // ---------- Teclado ----------
  function aoTeclar(ev) {
    const doc = ev.currentTarget;
    const naPagina = doc === document;
    if (naPagina && !raiz.contains(document.activeElement)) return;
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const alvo = ev.target;
    const emControle = alvo && (alvo.tagName === 'BUTTON' || alvo.tagName === 'INPUT' || alvo.tagName === 'SELECT');
    const k = ev.key;
    let feito = true;
    if (k === ' ' && !emControle) motor.alternarPausa();
    else if (k === 'ArrowLeft' || k === 'r' || k === 'R') api.rever();
    else if (k === 's' || k === 'S') api.salvarFrase();
    else if (k === 't' || k === 'T') cicloMostrar();
    else if (k === '+' || k === '=') mudarEscala(1);
    else if (k === '-' || k === '_') mudarEscala(-1);
    else if (k === 'Escape') feito = fecharPalavra() || fecharMenu() || (api.fechar && api.fechar());
    else if (k === '?') abrirMenu(null, api.extrasDoMenu);
    else feito = false;
    if (feito) ev.preventDefault();
  }

  // ---------- Janela flutuante real e painel de reserva ----------
  const temPip = 'documentPictureInPicture' in window;
  const $ = (s) => document.querySelector(s);
  const doca = () => $('#doca');

  async function abrirJanela(largura, altura) {
    if (!temPip) { aviso('Sem janela flutuante neste navegador: use o painel'); return null; }
    if (pipJanela) { pipJanela.close(); }
    const w = await window.documentPictureInPicture.requestWindow({ width: largura, height: altura });
    pipJanela = w;
    const d = w.document;
    d.documentElement.lang = 'pt-BR';
    d.documentElement.classList.add('fx-doc');
    d.title = 'Frasy: legenda';
    const meta = d.createElement('meta');
    meta.name = 'color-scheme';
    meta.content = 'dark light';
    d.head.append(meta);
    // TODO o CSS da legenda (com as fontes em data: URL) vai junto. Nada de <link>, nada carregado depois.
    const st = d.createElement('style');
    st.textContent = $('#estilo-legenda').textContent;
    d.head.append(st);
    d.body.append(raiz);
    d.addEventListener('keydown', aoTeclar);
    w.addEventListener('pagehide', () => {
      pipJanela = null;
      doca().append(raiz);
      $('#pg-na-janela').hidden = true;
      aplicarAjustes();
      api.render('lugar');
      atualizarBotoes();
    });
    $('#pg-na-janela').hidden = false;
    aplicarAjustes();
    api.render('lugar');
    atualizarBotoes();
    raiz.querySelector('button')?.focus();
    return w;
  }
  function trazerDeVolta() { if (pipJanela) pipJanela.close(); }

  function atualizarBotoes() {
    const b = $('#pg-abrir');
    if (!b) return;
    b.textContent = pipJanela ? 'Reabrir no tamanho escolhido' : 'Abrir janela flutuante';
  }

  // Painel arrastável (o mesmo que o Safari e o Firefox usam).
  function prepararPainel() {
    const painel = $('#painel');
    const alca = $('#painel-alca');
    let ini = null;
    alca.addEventListener('pointerdown', (ev) => {
      if (ev.target.closest('button')) return;
      const r = painel.getBoundingClientRect();
      const pai = painel.offsetParent.getBoundingClientRect();
      ini = { x: ev.clientX, y: ev.clientY, l: r.left - pai.left, t: r.top - pai.top };
      alca.setPointerCapture(ev.pointerId);
    });
    alca.addEventListener('pointermove', (ev) => {
      if (!ini) return;
      painel.style.left = ini.l + ev.clientX - ini.x + 'px';
      painel.style.top = ini.t + ev.clientY - ini.y + 'px';
      painel.style.right = painel.style.bottom = 'auto';
    });
    alca.addEventListener('pointerup', () => (ini = null));
    // Teclado: setas movem o painel quando a alça tem foco.
    alca.addEventListener('keydown', (ev) => {
      const d = { ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] }[ev.key];
      if (!d) return;
      ev.preventDefault();
      painel.style.left = painel.offsetLeft + d[0] + 'px';
      painel.style.top = painel.offsetTop + d[1] + 'px';
    });
  }
  function tamanhoDoPainel(w, h2) {
    const c = doca();
    c.style.width = w + 'px';
    c.style.height = h2 + 'px';
  }

  // ---------- Página ----------
  function prepararPagina() {
    document.querySelectorAll('[name="cenario"]').forEach((r) => r.addEventListener('change', () => {
      motor.definirCenario(r.value);
      $('#palco').dataset.cenario = r.value;
      if (conceito.modoPorCenario) definir('modo', conceito.modoPorCenario[r.value]);
    }));
    $('#pg-abrir').addEventListener('click', () => {
      const [w, h2] = $('#pg-tamanho').value.split('x').map(Number);
      abrirJanela(w, h2);
    });
    $('#pg-trazer').addEventListener('click', trazerDeVolta);
    document.querySelectorAll('[data-painel]').forEach((b) => b.addEventListener('click', () => {
      const [w, h2] = b.dataset.painel.split('x').map(Number);
      tamanhoDoPainel(w, h2);
    }));
    $('#sim-negar').addEventListener('change', (e) => motor.definirSimulacao('negarPermissao', e.target.checked));
    $('#sim-semaudio').addEventListener('change', (e) => motor.definirSimulacao('semAudio', e.target.checked));
    $('#sim-offline').addEventListener('change', (e) => motor.definirOnline(!e.target.checked));
    $('#sim-movimento').addEventListener('change', (e) => { if (e.target.checked) raiz.dataset.semMovimento = ''; else delete raiz.dataset.semMovimento; });
    document.querySelectorAll('[data-forcar]').forEach((b) => b.addEventListener('click', () => {
      motor.forcar(b.dataset.forcar);
      $('#sim-offline').checked = b.dataset.forcar === 'semConexao';
    }));
    if (!temPip) {
      $('#pg-sem-pip').hidden = false;
      $('#pg-abrir').disabled = true;
    }
    document.addEventListener('keydown', aoTeclar);
    prepararPainel();
  }

  // ---------- Liga tudo ----------
  function montar() {
    raiz.append(anunciador);
    doca().append(raiz);
    aplicarAjustes();
    const ctx = {
      raiz, motor, ajustes, definir, h, icone, btnIcone, aviso, anunciar, cartaz,
      abrirPalavra, fecharPalavra, textoTocavel, salvarFrase, abrirMenu, fecharMenu,
      cicloMostrar, mudarEscala, MOSTRAR,
      emPip: () => !!pipJanela,
    };
    api = conceito.criar(ctx);
    motor.assinar((tipo, fala) => {
      if (tipo === 'final') anunciar(`${fala.falante}: ${fala.original}`);
      if (tipo === 'traducao' && ajustes.mostrar !== 'original') anunciar(fala.traducao);
      if (tipo === 'estado' || tipo === 'cenario') { fecharPalavra(); }
      api.render(tipo, fala);
    });
    prepararPagina();
    api.render('estado');
    if (conceito.modoPorCenario) definir('modo', conceito.modoPorCenario[motor.cenarioId]);
  }

  // Para a verificação automática (Playwright) e para quem quiser brincar no console.
  window.__frasy = { motor, ajustes, definir, abrirJanela, trazerDeVolta, tamanhoDoPainel, raiz, temPip, abrirPalavra, mudarEscala, janela: () => pipJanela };
  document.addEventListener('DOMContentLoaded', montar);
})();
