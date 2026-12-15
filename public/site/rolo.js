/*
 * O FILME DA HOME, ROLADO PELA PÁGINA (motor portado do scroll-scrub do Higgsfield, em JS puro).
 *
 *  - Um plano-sequência só (`data-filme` no rolo); cada capítulo (`[data-capitulo]`) é um trecho dele
 *    (`data-de`/`data-ate`, em segundos) e a rolagem anda pelo filme sem corte. As capas (`[data-camada]`,
 *    um quadro de cada trecho) se revezam por distância até o filme pintar.
 *  - O filme é baixado inteiro (Blob) logo depois da primeira tela (fim do `load` + ócio, ou o primeiro
 *    gesto), e nunca com economia de dados ou rede 2G/3G (ficam as capas): pular de quadro não depende do servidor aceitar
 *    pedidos por partes (a produção responde 200 a `Range`, e o Safari não toca vídeo assim), e voltar a
 *    rolagem não baixa de novo.
 *  - Começa SEMPRE pelo de 720p (`data-filme-celular`, metade do tamanho): o filme aparece na metade do
 *    tempo. Depois, só em tela com muitos pixels de verdade e conexão boa, baixa o de 1080p (`data-filme`)
 *    por trás e troca no mesmo quadro.
 *  - Topo vivo: parado no topo, o trecho do primeiro capítulo toca sozinho, mudo, em laço (com um esmaecer
 *    para a capa na volta). Ao rolar, a rolagem manda, partindo de onde o filme estava, sem salto.
 *  - Pulos enfileirados: nunca pede um quadro novo enquanto o anterior ainda decodifica (`video.seeking`).
 *  - Suavização (0,2 por quadro) e limiar por aparelho, para não tremer.
 *  - iPhone: o primeiro toque "acorda" o vídeo (play/pause); sem isso o Safari não pinta o quadro pedido.
 *  - Movimento reduzido: o filme carrega e SEGUE A ROLAGEM, porque é movimento que a própria pessoa
 *    comanda (como rolar uma foto). Sai o que se mexe sozinho: sem topo vivo, sem suavização (o quadro
 *    acompanha a rolagem sem inércia), sem o voo das palavras e sem Lenis.
 *  - Roda de mouse em degraus (Windows): normalizada por `roda.js` (linhas e páginas em pixels, teto por
 *    clique e de velocidade no filme), depois suavizada pelo Lenis; com movimento reduzido, rola na hora com
 *    os mesmos tetos. O toque segue nativo. O filme anda no máximo 12 s por segundo (sem teleporte).
 * Sem este arquivo, a home continua inteira: as capas paradas e todo o texto.
 */
(() => {
  const rolo = document.getElementById('rolo');
  if (!rolo) return;
  document.documentElement.classList.add('js');
  const menos = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const toque = matchMedia('(hover: none) and (pointer: coarse)').matches;
  const pequena = matchMedia('(max-width: 860px)');
  const con = navigator.connection;
  const economia = !!(con && (con.saveData || /2g/.test(con.effectiveType || '')));
  const celular = () => toque || pequena.matches || economia;
  // Sem filme com economia de dados ou rede lenta (2G/3G): 9,8 MB não cabem; ficam as capas e o texto.
  const semFilme = !!(con && (con.saveData || /(^|-)(2g|3g)$/.test(con.effectiveType || '')));
  const lim = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const suave = (x) => {
    x = lim(x);
    return x * x * (3 - 2 * x);
  };

  // A roda normalizada (`roda.js`): degraus do Windows (linhas, páginas, rajadas) viram passos com teto, e
  // dentro do filme a velocidade tem teto, para nenhum capítulo passar sem ser visto. Três modos:
  //  - suave: Lenis (lerp 0,1) recebe o delta já normalizado pelo `virtualScroll`;
  //  - direta (movimento reduzido ou Lenis ausente): a roda é interceptada e rola na hora, sem suavizar,
  //    com os mesmos tetos; o trackpad segue nativo enquanto não estoura o teto;
  //  - nativa (toque): nada é interceptado.
  const roda = window.FrasyRoda;
  const estadoDaRoda = roda && roda.novoEstadoDaRoda();
  // O teto de velocidade só vale no filme (e uma tela depois); o resto da página rola livre.
  const noFilme = () => scrollY < topoDoRolo + total + 2 * alturaTela;
  let lenis = null;
  if (!menos && !toque && window.Lenis) {
    lenis = new window.Lenis({
      lerp: 0.1,
      smoothWheel: true,
      virtualScroll: (d) => {
        const e = d.event;
        if (!roda || !e.type.includes('wheel') || e.ctrlKey) return true;
        const r = roda.normalizarRoda(e, estadoDaRoda, {
          alturaTela,
          limitar: noFilme(),
          adiante: lenis.targetScroll - lenis.animatedScroll,
        });
        d.deltaY = r.px;
        // Delta zerado pelo teto: o Lenis deixaria passar para a rolagem nativa.
        if (!r.px && r.bruto) {
          e.preventDefault();
          return false;
        }
        return true;
      },
    });
    const passo = (t) => {
      lenis.raf(t);
      requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
    // Home/End: em vez do salto, uma rolagem com velocidade limitada, para o filme e os capítulos passarem.
    addEventListener('keydown', (e) => {
      if ((e.key !== 'End' && e.key !== 'Home') || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.target.closest?.('input, textarea, select, [contenteditable]')) return;
      const destino = e.key === 'End' ? lenis.limit : 0;
      e.preventDefault();
      lenis.scrollTo(destino, {
        duration: lim(Math.abs(destino - scrollY) / (6 * alturaTela), 0.6, 3),
        easing: suave,
      });
    });
  } else if (!toque && roda) {
    addEventListener(
      'wheel',
      (e) => {
        if (e.ctrlKey || e.defaultPrevented || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
        const limitar = noFilme();
        const r = roda.normalizarRoda(e, estadoDaRoda, { alturaTela, limitar });
        if (r.tipo === 'trackpad' && Math.abs(r.px - r.bruto) < 0.5) return;
        if (!limitar && e.deltaMode === 0 && Math.abs(r.px - r.bruto) < 0.5) return;
        e.preventDefault();
        if (r.px) scrollBy({ top: r.px, behavior: 'instant' });
      },
      { passive: false },
    );
  }
  rolo.dataset.rolagem = lenis ? 'suave' : !toque && roda ? 'direta' : 'nativa';

  const rota = document.getElementById('rota');
  const camadas = [...rolo.querySelectorAll('[data-camada]')];
  const caps = [...rolo.querySelectorAll('[data-capitulo]')];
  // UM filme para o rolo inteiro: cada capítulo é um trecho dele (`data-de`/`data-ate`, em segundos) e a
  // rolagem anda pelo filme sem corte. As capas (`[data-camada]`, um quadro de cada trecho) ficam por baixo
  // até o filme pintar o primeiro quadro.
  const filme = {
    camada: rolo.querySelector('[data-filme-camada]'),
    clipe: rolo.dataset.filme,
    clipeCelular: rolo.dataset.filmeCelular,
    alvo: 0,
    atual: 0,
    // Ao sair do topo vivo, a diferença entre onde o filme estava e onde a rolagem manda; some aos poucos.
    desvio: 0,
  };
  // Parado no topo (e sem movimento reduzido): o primeiro trecho toca sozinho.
  let noTopo = true;
  let vivo = false;
  const seg = caps.map((el, i) => {
    const s = {
      el,
      camada: camadas[i],
      de: Number(el.dataset.de),
      ate: Number(el.dataset.ate),
      ini: 0,
      fim: 0,
    };
    const leg = el.querySelector('[data-leg]');
    if (leg) {
      const o = leg.querySelector('.o');
      const chave = o.dataset.chave;
      o.replaceChildren(
        ...o.textContent.split(' ').map((p) => {
          const w = Object.assign(document.createElement('span'), { textContent: p + ' ' });
          // A palavra que a cena explica ganha o sublinhado e é a que voa para "Suas palavras".
          if (chave && p.replace(/[^\p{L}\p{N}'-]/gu, '') === chave) {
            w.textContent = p.replace(chave, '');
            const c = Object.assign(document.createElement('span'), { className: 'chave', textContent: chave });
            w.prepend(c);
            w.append(' ');
            s.chave = c;
          }
          return w;
        }),
      );
      s.palavras = [...o.children];
      s.trad = leg.querySelector('.t');
      s.leg = leg;
    }
    // Onde está quem fala, no quadro do filme, em pontos no tempo: [[segundo, x%, y%], ...].
    s.fonte = (el.dataset.fonte || '')
      .split(',')
      .filter(Boolean)
      .map((p) => p.split(':').map(Number));
    return s;
  });

  // Marcas por cima do filme: o pulso na fonte do som, o fio até a legenda e o contador de palavras.
  const palco = rolo.querySelector('.rolo-palco');
  const marcas = rolo.querySelector('.marcas');
  const fio = marcas.querySelector('path');
  const pulso = marcas.querySelector('.pulso-do-som');
  const contador = rolo.querySelector('[data-contador]');
  let contadas = 0;
  const LIMIAR_DE_GUARDAR = 0.62;

  // Um ponto do quadro (em % do vídeo 16:9) na tela, com o recorte do `object-fit: cover`.
  function naTela(x, y) {
    const r = palco.getBoundingClientRect();
    const k = Math.max(r.width / 16, r.height / 9);
    const w = 16 * k;
    const h = 9 * k;
    return [(r.width - w) / 2 + (x / 100) * w, (r.height - h) / 2 + (y / 100) * h, r];
  }

  function fonteNoTempo(f, t) {
    if (!f.length || t < f[0][0] || t > f[f.length - 1][0]) return null;
    for (let i = 1; i < f.length; i++) {
      if (t <= f[i][0]) {
        const [t0, x0, y0] = f[i - 1];
        const [t1, x1, y1] = f[i];
        const a = (t - t0) / Math.max(t1 - t0, 0.001);
        return [x0 + (x1 - x0) * a, y0 + (y1 - y0) * a];
      }
    }
    return f[f.length - 1].slice(1);
  }

  function desenharMarcas() {
    const s = seg[ativo];
    const pintado = filme.camada.dataset.pintado !== undefined;
    const ponto = s && pintado && !menos ? fonteNoTempo(s.fonte, filme.atual) : null;
    marcas.classList.toggle('ligadas', !!ponto);
    if (!ponto) return;
    const [px, py, r] = naTela(ponto[0], ponto[1]);
    pulso.style.transform = `translate(${px}px, ${py}px)`;
    if (!s.leg) return;
    const l = s.leg.getBoundingClientRect();
    const lx = l.right - r.left;
    const ly = l.top - r.top + 18;
    const meioX = (lx + px) / 2;
    fio.setAttribute('d', `M${lx} ${ly} C ${meioX} ${ly}, ${meioX} ${py}, ${px} ${py}`);
  }

  // A palavra da cena "voa" da legenda até o contador, que sobe. Voltando a rolagem, o número só desce.
  function voar(de) {
    const a = de.getBoundingClientRect();
    const b = contador.getBoundingClientRect();
    const v = Object.assign(document.createElement('span'), {
      className: 'palavra-voando',
      textContent: de.textContent,
    });
    v.style.transform = `translate(${a.left}px, ${a.top}px)`;
    document.body.append(v);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        v.style.transform = `translate(${b.left}px, ${b.top}px) scale(.6)`;
        v.style.opacity = '0.2';
      }),
    );
    setTimeout(() => {
      v.remove();
      contador.classList.add('bateu');
      setTimeout(() => contador.classList.remove('bateu'), 260);
    }, 700);
  }
  // O de 720p primeiro, em todo lugar; o de 1080p só vale a troca com mais de ~1400 pixels físicos na
  // largura (1366×768 com escala 100% fica no 720p) e sem sinal de conexão fraca.
  const fonteDe = (f) => f.clipeCelular || f.clipe;
  const vale1080 = () => {
    if (!filme.clipeCelular || celular() || innerWidth * (devicePixelRatio || 1) < 1400) return false;
    return !con || (con.effectiveType === '4g' && !(con.downlink < 5));
  };

  let topoDoRolo = 0;
  let total = 1;
  let alturaTela = innerHeight;
  let largura = innerWidth;
  let sujo = true;
  let ativo = -1;
  let gesto = false;

  caps.forEach((el, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = el.dataset.rotulo;
    b.addEventListener('click', () => {
      const y = topoDoRolo + seg[i].ini + 0.3 * (seg[i].fim - seg[i].ini);
      if (lenis) lenis.scrollTo(y);
      else scrollTo({ top: y, behavior: menos ? 'auto' : 'smooth' });
    });
    rota.append(b);
  });
  const botoes = [...rota.children];

  function medir() {
    const y = scrollY;
    topoDoRolo = rolo.getBoundingClientRect().top + y;
    alturaTela = innerHeight;
    largura = innerWidth;
    for (const s of seg) {
      const r = s.el.getBoundingClientRect();
      s.ini = r.top + y - topoDoRolo;
      s.fim = s.ini + r.height - alturaTela;
    }
    total = Math.max(seg[seg.length - 1].fim, 1);
    sujo = true;
  }

  async function acordar(v) {
    if (!v || !celular()) return;
    try {
      await v.play();
      v.pause();
    } catch {
      /* fica a capa; o próximo gesto tenta de novo */
    }
  }

  async function baixar(fonte) {
    const r = await fetch(fonte);
    if (!r.ok) throw new Error(String(r.status));
    return URL.createObjectURL(await r.blob());
  }

  function novoVideo(url, fonte) {
    const v = document.createElement('video');
    v.muted = true;
    v.playsInline = true;
    v.preload = 'auto';
    v.setAttribute('muted', '');
    v.setAttribute('playsinline', '');
    v.dataset.fonte = fonte;
    v.src = url;
    return v;
  }

  async function carregar(s) {
    if (s.carregando || s.pronto || s.falhou) return;
    s.carregando = true;
    try {
      const fonte = fonteDe(s);
      const url = await baixar(fonte);
      const v = novoVideo(url, fonte);
      const pintou = () => {
        s.camada.dataset.pintado = '';
      };
      v.addEventListener(
        'loadedmetadata',
        () => {
          s.pronto = true;
          s.carregando = false;
          sujo = true;
        },
        { once: true },
      );
      v.addEventListener(
        'loadeddata',
        () => {
          if (gesto) acordar(v);
        },
        { once: true },
      );
      v.addEventListener('seeked', pintou, { once: true });
      v.addEventListener('playing', pintou, { once: true });
      v.addEventListener(
        'error',
        () => {
          s.falhou = true;
          s.carregando = false;
          v.remove();
        },
        { once: true },
      );
      s.camada.append(v);
      s.video = v;
      s.url = url;
    } catch {
      s.falhou = true;
      s.carregando = false;
    }
  }

  // O de 1080p, baixado por trás depois do 720p já na tela. Troca quando o novo tem o mesmo quadro pintado.
  async function melhorar(s) {
    s.melhorando = true;
    try {
      const url = await baixar(s.clipe);
      const v = novoVideo(url, s.clipe);
      v.style.opacity = '0';
      v.addEventListener(
        'loadedmetadata',
        () => {
          v.currentTime = s.video.currentTime;
        },
        { once: true },
      );
      v.addEventListener(
        'seeked',
        () => {
          const velho = s.video;
          const urlVelha = s.url;
          if (!velho.paused) v.play().catch(() => {});
          v.style.opacity = velho.style.opacity;
          s.video = v;
          s.url = url;
          velho.remove();
          URL.revokeObjectURL(urlVelha);
          if (gesto) acordar(v);
        },
        { once: true },
      );
      v.addEventListener('error', () => v.remove(), { once: true });
      s.camada.append(v);
    } catch {
      /* fica o de 720p */
    }
  }

  function lerRolagem() {
    const y = lim(scrollY - topoDoRolo, 0, total + alturaTela);
    const passagem = 0.35 * alturaTela;
    let atual = 0;
    seg.forEach((s, i) => {
      if (y >= s.ini - alturaTela * 0.5) atual = i;
      const local = lim((y - s.ini) / Math.max(s.fim - s.ini, 1));
      const fora = y < s.ini ? s.ini - y : y > s.fim ? y - s.fim : 0;
      const op = menos ? (fora === 0 ? 1 : 0) : suave(1 - fora / passagem);
      s.camada.style.opacity = i === 0 && y <= s.ini ? '1' : String(op);
      s.camada.style.zIndex = i === atual ? '2' : '1';
      if (s.palavras) {
        // O primeiro capítulo abre a página: a frase já vem adiantada, com a tradução à vista.
        const k = i === 0 ? lim(local + 0.6) : local;
        const n = Math.max(1, Math.ceil(lim(k / 0.5) * s.palavras.length));
        s.palavras.forEach((p, j) => {
          p.style.opacity = j < n ? '1' : '0';
        });
        s.trad.classList.toggle('oculta', k < 0.5);
        if (s.chave) s.chave.classList.toggle('acesa', k >= 0.5);
        s.guardada = !!s.chave && k >= LIMIAR_DE_GUARDAR;
      }
    });
    const agora = seg.filter((s) => s.guardada).length;
    if (agora !== contadas) {
      if (agora > contadas && !menos) {
        const nova = seg.filter((s) => s.guardada).pop();
        if (nova?.chave) voar(nova.chave);
      }
      contadas = agora;
      contador.textContent = String(contadas);
      // O número novo entra de baixo (a animação recomeça a cada troca).
      contador.classList.remove('troca');
      void contador.offsetWidth;
      contador.classList.add('troca');
    }
    if (atual !== ativo) {
      ativo = atual;
      botoes.forEach((b, j) =>
        j === ativo ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current'),
      );
      // O capítulo na tela: o CSS desenha o traço do kicker, o marca-texto do título e o sublinhado do corpo.
      caps.forEach((el, j) => el.classList.toggle('atual', j === ativo));
    }
    rolo.style.setProperty('--progresso', String(lim(y / total)));
    // O tempo do filme: cada capítulo vai do seu `de` ao seu `ate` enquanto a caixa dele passa (até o
    // começo da próxima), então a passagem entre capítulos é o próprio filme andando.
    let t = seg[0].de;
    seg.forEach((s, i) => {
      const prox = seg[i + 1];
      const fimDaCaixa = prox ? prox.ini : s.fim;
      if (y >= s.ini) t = s.de + lim((y - s.ini) / Math.max(fimDaCaixa - s.ini, 1)) * (s.ate - s.de);
    });
    filme.alvo = t;
    noTopo = y < 2;
    if (liberado && !semFilme && y < total + 1.5 * alturaTela) carregar(filme);
    if (filme.pronto && !filme.melhorando && vale1080()) melhorar(filme);
  }

  // Topo vivo: o trecho do primeiro capítulo em laço. Esmaece para a capa (quase o primeiro quadro) no fim
  // e volta dela no começo, então a emenda do laço não aparece.
  const ESMAECER = 0.5;
  function topoVivo(v) {
    const { de, ate } = seg[0];
    if (v.paused) {
      if (v.currentTime < de || v.currentTime >= ate - 0.05) v.currentTime = de;
      // Autoplay recusado (economia de bateria, por exemplo): fica a rolagem.
      v.play().catch(() => {
        filme.semVivo = true;
      });
    }
    if (v.currentTime >= ate - 0.05) v.currentTime = de;
    if (filme.camada.dataset.pintado !== undefined) {
      const t = v.currentTime;
      v.style.opacity = String(lim(Math.min((t - de) / 0.3, (ate - t) / ESMAECER)));
    }
    filme.atual = v.currentTime;
  }

  // Teto do filme: no máximo 12 s de filme por segundo de tela (0,2 s por quadro a 60 Hz). Na rolagem mais
  // rápida que a roda permite (~3 telas/s), o filme acompanha; num salto (End, barra de rolagem, PageDown),
  // ele corre até lá em vez de teleportar, passando pelos capítulos do meio.
  const FILME_POR_SEGUNDO = 12;
  function videos(dt) {
    const v = filme.video;
    if (!v || !filme.pronto) return;
    const querVivo = !menos && noTopo && !document.hidden && !filme.semVivo;
    if (querVivo) {
      vivo = true;
      if (!v.seeking) topoVivo(v);
      return;
    }
    if (vivo) {
      // Saiu do topo: a rolagem manda, a partir de onde o filme estava (o desvio some em ~1 s).
      vivo = false;
      v.pause();
      v.style.opacity = '';
      filme.atual = v.currentTime;
      filme.desvio = v.currentTime - filme.alvo;
    }
    if (v.seeking) return;
    filme.desvio *= 0.94;
    if (Math.abs(filme.desvio) < 0.01) filme.desvio = 0;
    const alvo = filme.alvo + filme.desvio;
    if (Math.abs(filme.atual - alvo) < 0.01 && filme.camada.dataset.pintado !== undefined) return;
    // Movimento reduzido: o quadro vai direto aonde a rolagem manda, sem inércia (só com o teto).
    const teto = FILME_POR_SEGUNDO * dt;
    filme.atual += lim(menos ? alvo - filme.atual : (alvo - filme.atual) * 0.2, -teto, teto);
    const t = lim(filme.atual, 0, (v.duration || 1) - 0.05);
    // Ainda sem quadro pintado (movimento reduzido abre no topo, sem tocar): um pulo pinta o primeiro.
    const semQuadro = filme.camada.dataset.pintado === undefined;
    if (semQuadro || Math.abs(v.currentTime - t) > (celular() ? 0.04 : 0.02)) {
      try {
        v.currentTime = t;
      } catch {
        /* segue o último quadro pintado */
      }
    }
  }

  let antes = 0;
  function tique(agora) {
    // Intervalo do quadro, com teto de 1/30 s (aba que volta do fundo não ganha um salto de uma vez).
    const dt = antes ? lim((agora - antes) / 1000, 0, 1 / 30) : 1 / 60;
    antes = agora;
    if (sujo) {
      sujo = false;
      lerRolagem();
    }
    videos(dt);
    desenharMarcas();
    requestAnimationFrame(tique);
  }

  addEventListener(
    'scroll',
    () => {
      sujo = true;
    },
    { passive: true },
  );
  addEventListener('resize', () => {
    if (toque && innerWidth === largura) return;
    medir();
  });
  addEventListener('orientationchange', medir);
  const primeiroGesto = () => {
    if (gesto) return;
    gesto = true;
    acordar(filme.video);
  };
  addEventListener('pointerdown', primeiroGesto, { once: true, passive: true });
  addEventListener('touchstart', primeiroGesto, { once: true, passive: true });
  // O filme só começa a baixar depois da primeira tela: com 4G lento, os 9,8 MB disputavam a banda com a
  // capa (o LCP) e com as fontes (LCP de 9 s, auditoria de 14/12/2026). Libera quando a página terminou de
  // carregar e o navegador ficou ocioso, ou antes, no primeiro gesto (rolar, tocar, teclar).
  let liberado = false;
  const liberar = () => {
    if (liberado) return;
    liberado = true;
    sujo = true;
  };
  for (const ev of ['scroll', 'pointerdown', 'touchstart', 'keydown', 'wheel'])
    addEventListener(ev, liberar, { once: true, passive: true });
  const depoisDoLoad = () => {
    const ocioso = window.requestIdleCallback || ((f) => setTimeout(f, 1));
    setTimeout(() => ocioso(liberar, { timeout: 2000 }), 500);
  };
  if (document.readyState === 'complete') depoisDoLoad();
  else addEventListener('load', depoisDoLoad, { once: true });
  medir();
  requestAnimationFrame(tique);

  // Entradas suaves (títulos e cartões) e o marca-texto: a classe `js` no <html> só esconde o que este
  // arquivo vai revelar; sem ele, tudo fica visível.
  const revelar = new IntersectionObserver(
    (itens) => {
      for (const it of itens) {
        if (!it.isIntersecting) continue;
        it.target.classList.add('visto');
        revelar.unobserve(it.target);
      }
    },
    { rootMargin: '0px 0px -12% 0px' },
  );
  document.querySelectorAll('[data-revelar]').forEach((el) => revelar.observe(el));

  // O fluxo (computador): o passo no meio da tela troca a tela da janela fixa e só ela toca.
  const quadros = [...document.querySelectorAll('[data-quadro]')];
  const passos = [...document.querySelectorAll('[data-passo]')];
  const pontos = [...document.querySelectorAll('.fluxo-pontos span')];
  const largo = matchMedia('(min-width: 901px)');
  let passoAtivo = -1;
  const ativarPasso = (i) => {
    if (i === passoAtivo) return;
    passoAtivo = i;
    quadros.forEach((q, j) => {
      const v = q.querySelector('video');
      q.classList.toggle('ativo', j === i);
      if (j === i && largo.matches) {
        if (v.preload === 'none') v.preload = 'auto';
        v.currentTime = 0;
        if (!menos) v.play().catch(() => {});
      } else v.pause();
    });
    passos.forEach((p, j) => p.classList.toggle('ativo', j === i));
    pontos.forEach((p, j) => p.classList.toggle('ativo', j === i));
  };
  if (passos.length) {
    passos[0].classList.add('ativo');
    // Ativo = o passo cujo TEXTO está mais perto do meio da tela (onde fica a janela), e não o primeiro
    // cuja caixa cruzou o meio: assim o título que você lê é o da tela que está tocando.
    const textos = passos.map((p) => p.querySelector('.passo-texto'));
    let pedido = false;
    const escolher = () => {
      pedido = false;
      const meio = innerHeight / 2;
      let melhor = 0;
      let menor = Infinity;
      textos.forEach((t, i) => {
        const r = t.getBoundingClientRect();
        const d = Math.abs(r.top + r.height / 2 - meio);
        if (d < menor) {
          menor = d;
          melhor = i;
        }
      });
      ativarPasso(melhor);
    };
    const secao = document.getElementById('alem');
    let naSecao = false;
    new IntersectionObserver(([it]) => {
      naSecao = it.isIntersecting;
      if (naSecao) escolher();
    }).observe(secao);
    addEventListener(
      'scroll',
      () => {
        if (!naSecao || pedido) return;
        pedido = true;
        requestAnimationFrame(escolher);
      },
      { passive: true },
    );
    // A janela só toca enquanto aparece.
    const tela = document.querySelector('.fluxo-tela');
    new IntersectionObserver(([it]) => {
      const v = quadros[passoAtivo]?.querySelector('video');
      if (!v || !largo.matches) return;
      if (it.isIntersecting && !menos) v.play().catch(() => {});
      else v.pause();
    }).observe(tela);
  }
  // Telas do app: só tocam quando aparecem.
  const visor = new IntersectionObserver(
    (itens) => {
      for (const it of itens) {
        const v = it.target;
        if (it.isIntersecting) {
          if (v.preload === 'none') v.preload = 'auto';
          if (!menos) v.play().catch(() => {});
        } else v.pause();
      }
    },
    { threshold: 0.35 },
  );
  document.querySelectorAll('[data-quando-visivel]').forEach((v) => visor.observe(v));

  // Antes e depois: os dois lados tocam juntos; o controle move a divisa.
  const sem = document.getElementById('cmp-sem');
  const com = document.getElementById('cmp-com');
  const controle = document.getElementById('cmp-controle');
  if (sem && com && controle) {
    const camada = document.getElementById('cmp-camada');
    const divisor = document.getElementById('cmp-divisor');
    const mover = () => {
      camada.style.clipPath = `inset(0 0 0 ${controle.value}%)`;
      divisor.style.left = controle.value + '%';
    };
    controle.addEventListener('input', mover);
    mover();
    // Na primeira vez que aparece, o puxador balança uma vez, convidando ao arrasto (nunca depois de um toque).
    let mexeu = false;
    let balancou = false;
    ['pointerdown', 'keydown', 'input'].forEach((ev) => controle.addEventListener(ev, () => (mexeu = true)));
    const balancar = () => {
      const meio = Number(controle.value);
      const t0 = performance.now();
      const passo = (agora) => {
        if (mexeu) return;
        const t = Math.min((agora - t0) / 1800, 1);
        controle.value = String(meio + 22 * Math.sin(t * Math.PI * 2) * (1 - t));
        mover();
        if (t < 1) requestAnimationFrame(passo);
        else {
          controle.value = String(meio);
          mover();
        }
      };
      requestAnimationFrame(passo);
    };
    new IntersectionObserver(
      ([it]) => {
        if (it.isIntersecting && !menos && !balancou && !mexeu && it.intersectionRatio >= 0.6) {
          balancou = true;
          balancar();
        }
      },
      { threshold: 0.6 },
    ).observe(document.getElementById('comparar'));
    new IntersectionObserver(
      ([it]) => {
        if (it.isIntersecting && !menos) {
          sem.play().catch(() => {});
          com.play().catch(() => {});
        } else {
          sem.pause();
          com.pause();
        }
      },
      { threshold: 0.4 },
    ).observe(document.getElementById('comparar'));
    setInterval(() => {
      if (Math.abs(sem.currentTime - com.currentTime) > 0.15) com.currentTime = sem.currentTime;
    }, 500);
  }
})();
