// PROTÓTIPO C: CARTÃO QUE SE ADAPTA.
// Um cartão só, que muda de forma com a janela (container queries, sem JS de layout):
//   tira     janela baixa: disco | frase | 2 botões, numa linha (jogo, canto da tela)
//   quadrado o padrão: topo com o disco, a frase grande, o trilho das últimas frases embaixo
//   coluna   janela alta e estreita: o trilho vira a lista "Antes" e aparecem as palavras novas
//   grande   janela larga e alta: frase à esquerda, palavras da conversa à direita
// O disco é o play/pausa e mostra o nível do som (a pessoa vê que o Frasy está ouvindo).
// O trilho deixa voltar no tempo: cada pedaço é uma frase; tocar mostra aquela frase no cartão.

(function () {
  'use strict';

  window.FrasyConceito = {
    id: 'c',
    nome: 'Cartão',
    temaInicial: 'escuro',

    criar(ctx) {
      const { raiz, motor, h, icone, btnIcone } = ctx;
      let revendo = null;
      const cores = new Map();
      const cor = (n) => { if (!cores.has(n)) cores.set(n, cores.size % 4); return cores.get(n); };

      // ---------- Esqueleto ----------
      const disco = h('button.c-disco', { type: 'button', 'data-acao': 'pausa', onclick: () => motor.alternarPausa() });
      const estadoTxt = h('span.c-estado-txt');
      const cenaTxt = h('span.c-cena');
      const estado = h('div.c-estado', { role: 'status' }, estadoTxt, cenaTxt);
      const bIdioma = h('button.fx-btn.c-idioma', { type: 'button', 'data-acao': 'mostrar', onclick: () => ctx.cicloMostrar() });
      const bSalvar = h('button.fx-btn.fx-btn--icone', { type: 'button', 'data-acao': 'salvar-frase', onclick: () => salvarFrase() });
      const bRever = btnIcone('rever', 'Rever a frase anterior (←)', () => rever(-1), { 'data-acao': 'rever', class: 'fx-btn fx-btn--icone c-so-tira' });
      const bMenu = btnIcone('mais', 'Ajustes e atalhos', (e) => ctx.abrirMenu(e.currentTarget), { 'data-acao': 'menu' });
      const acoes = h('div.c-acoes', { role: 'toolbar', 'aria-label': 'Ações' }, bIdioma, bSalvar, bRever, bMenu);

      const quando = h('div.c-quando');
      const orig = h('p.c-orig', { lang: 'en' });
      const trad = h('p.c-trad');
      const vivo = h('p.c-vivo', { 'aria-hidden': 'true' });
      const cartao = h('section.c-cartao', { 'aria-label': 'Frase atual', 'data-rola': true }, quando, h('div.c-texto', {}, orig, trad), vivo);
      const trilhoLista = h('ol.c-trilho-lista');
      const trilho = h('nav.c-trilho', { 'aria-label': 'Frases anteriores' }, h('span.c-trilho-tit', {}, 'Antes'), trilhoLista);
      const palavrasLista = h('ul.c-palavras-lista');
      const palavrasTit = h('span.c-palavras-tit');
      const palavras = h('section.c-palavras', { 'aria-label': 'Palavras novas desta conversa' }, palavrasTit, palavrasLista);
      const corpo = h('div.c-corpo', {}, disco, estado, acoes, cartao, trilho, palavras);
      let cartazEl = null;
      let ultimoCartaz = '';
      raiz.append(corpo);

      // ---------- Ações ----------
      const finais = () => motor.falas.filter((f) => f.final);
      function rever(passo) {
        const fs = finais();
        if (!fs.length) return ctx.aviso('Ainda não tem frase para rever');
        if (revendo == null) revendo = fs[fs.length - 1 - (motor.falas[motor.falas.length - 1]?.final ? 1 : 0)]?.id ?? fs[0].id;
        else {
          const i = fs.findIndex((f) => f.id === revendo);
          const j = i + passo;
          if (j >= fs.length) revendo = null;
          else revendo = fs[Math.max(0, j)].id;
        }
        render('rever');
      }
      function salvarFrase() {
        const f = revendo != null ? motor.falas.find((x) => x.id === revendo) : finais().slice(-1)[0];
        ctx.salvarFrase(f);
      }

      // ---------- Render ----------
      // Fora da tira, o cartão fica parado na última frase COMPLETA (com tradução e palavras tocáveis),
      // e o que está sendo dito agora corre numa linha pequena embaixo. Na tira, mostra o agora.
      const ehTira = () => raiz.clientHeight <= 170;
      function falaDoCartao() {
        if (revendo != null) { const f = motor.falas.find((x) => x.id === revendo); if (f) return f; revendo = null; }
        const ultima = motor.falas[motor.falas.length - 1];
        if (ehTira()) return ultima;
        return finais().slice(-1)[0] || ultima;
      }

      let chaveCartao = '';
      let chaveTrilho = '';
      let chavePalavras = '';
      function render(tipo) {
        const e = motor.estado;
        raiz.dataset.estado = e;
        const ck = e + (motor.erro || '');
        if (ck !== ultimoCartaz) {
          ultimoCartaz = ck;
          const novo = ctx.cartaz();
          if (cartazEl) cartazEl.remove();
          cartazEl = novo;
          if (novo) raiz.append(novo);
        }
        const temLegenda = e === 'ativa' || e === 'pausada';
        corpo.hidden = !temLegenda;

        // Disco: nível do som em anel, ícone de pausa/play.
        disco.style.setProperty('--nivel', e === 'ativa' ? motor.nivel.toFixed(2) : 0);
        disco.dataset.tom = e === 'ativa' ? (motor.online ? 'vivo' : 'aviso') : 'parado';
        const icDisco = e === 'ativa' ? 'pausa' : 'play';
        if (disco._ic !== icDisco) {
          disco._ic = icDisco;
          disco.innerHTML = `<span class="c-disco-in">${icone(icDisco)}</span>`;
          disco.setAttribute('aria-label', e === 'ativa' ? 'Pausar (Espaço)' : 'Continuar (Espaço)');
          disco.title = disco.getAttribute('aria-label');
        }
        if (tipo === 'tique' && !motor.falando) return;

        estadoTxt.textContent = e === 'pausada' ? 'Pausada' : !motor.online ? 'Sem internet' : motor.falando ? 'Ao vivo' : 'Ouvindo';
        estado.dataset.tom = e === 'ativa' && !motor.online ? 'aviso' : e === 'pausada' ? 'pausa' : 'vivo';
        cenaTxt.textContent = motor.cenario().curto;
        bIdioma.innerHTML = icone('idiomas') + `<span>${{ ambas: 'EN+PT', original: 'EN', traducao: 'PT' }[ctx.ajustes.mostrar]}</span>`;
        bIdioma.setAttribute('aria-label', `Mostrando ${ctx.MOSTRAR.find(([k]) => k === ctx.ajustes.mostrar)[1].toLowerCase()}. Trocar (T)`);

        // Cartão.
        const f = falaDoCartao();
        raiz.toggleAttribute('data-revendo', revendo != null);
        const salva = f && f.final && motor.jaSalvo('frase', f.original);
        bSalvar.innerHTML = icone(salva ? 'salvo' : 'salvar');
        bSalvar.setAttribute('aria-label', salva ? 'Frase salva' : 'Salvar a frase (S)');
        bSalvar.title = bSalvar.getAttribute('aria-label');
        bSalvar.disabled = !f || !f.final;
        const k = f ? [f.id, f.original, f.final, f.traducao, f.pendente, motor.online, motor.salvos.length, revendo, e].join('|') : 'vazio' + e;
        if (k !== chaveCartao) {
          chaveCartao = k;
          if (!f) {
            quando.replaceChildren(h('span.c-ondas', { html: icone('ondas') }), h('span', {}, 'Ouvindo. Quando alguém falar, aparece aqui.'));
            orig.replaceChildren();
            trad.textContent = '';
            cartao.dataset.vazio = '1';
          } else {
            cartao.dataset.vazio = '0';
            cartao.dataset.cor = cor(f.falante);
            quando.replaceChildren(...[
              h('span.c-quem', {}, f.falante),
              revendo != null ? h('span.c-ha', {}, `há ${motor.idade(f)} s`) : null,
              revendo != null ? h('button.fx-btn.fx-btn--cheio.c-agora', { type: 'button', 'data-acao': 'ao-vivo', onclick: () => { revendo = null; render('rever'); } }, 'Voltar ao agora') : null,
              e === 'pausada' && revendo == null ? h('span.c-ha', {}, 'Pausada. Espaço continua.') : null].filter(Boolean));
            if (f.final) ctx.textoTocavel(f, orig);
            else {
              const ps = f.original.split(' ');
              orig.replaceChildren(...ps.flatMap((p, i) => {
                const n = i === f.corrigida ? h('span.c-conserto', {}, p) : document.createTextNode(p);
                return i ? [document.createTextNode(' '), n] : [n];
              }), h('span.c-cursor', { 'aria-hidden': 'true' }));
            }
            trad.dataset.vazia = f.traducao ? '0' : '1';
            trad.textContent = f.traducao || (f.pendente || (!motor.online && f.final) ? 'A tradução volta com a internet.' : f.final ? 'traduzindo…' : '');
          }
        }

        // A linha do "agora" (só quando o cartão não está mostrando a fala em andamento).
        const ultima = motor.falas[motor.falas.length - 1];
        const mostraVivo = ultima && !ultima.final && ultima !== f;
        vivo.hidden = !mostraVivo;
        if (mostraVivo) {
          vivo.dataset.cor = cor(ultima.falante);
          vivo.replaceChildren(h('span', {}, h('span.c-vivo-quem', {}, ultima.falante), ' ', ultima.original, h('span.c-cursor', { 'aria-hidden': 'true' })));
        }

        // Trilho: as últimas frases (e a que está sendo dita).
        const ult = motor.falas.slice(-12);
        const kt = ult.map((x) => x.id + (x.final ? 'f' : 'p') + (x.traducao ? 't' : '')).join(',') + revendo + motor.salvos.length;
        if (kt !== chaveTrilho) {
          chaveTrilho = kt;
          trilhoLista.replaceChildren(...ult.map((x) => {
            const palavrasN = x.original.split(' ').length;
            const atual = revendo === x.id || (revendo == null && x === ult[ult.length - 1]);
            return h('li', { style: { flexGrow: String(Math.max(1, palavrasN)) } },
              h('button.c-seg', {
                type: 'button', 'data-cor': cor(x.falante), 'data-final': x.final ? '1' : '0',
                'aria-current': atual ? 'true' : null,
                'aria-label': `${x.falante}: ${x.original}${x.final ? '' : ' (falando)'}`,
                title: `${x.falante}: ${x.original}`,
                onclick: () => { revendo = x === motor.falas[motor.falas.length - 1] ? null : x.id; render('rever'); },
              }, h('span.c-seg-quem', {}, x.falante), h('span.c-seg-txt', { lang: 'en' }, x.original), x.traducao ? h('span.c-seg-trad', {}, x.traducao) : null));
          }));
          trilhoLista.scrollTop = trilhoLista.scrollHeight;
        }

        // Palavras novas da conversa.
        const vistas = new Map();
        finais().forEach((x) => x.novas.forEach(([t, s]) => vistas.set(t.toLowerCase(), { termo: t, sig: s })));
        const kp = [...vistas.keys()].join(',') + motor.salvos.length;
        if (kp !== chavePalavras) {
          chavePalavras = kp;
          palavrasTit.textContent = vistas.size ? `Palavras novas (${vistas.size})` : 'Palavras novas';
          palavrasLista.replaceChildren(...(vistas.size
            ? [...vistas.values()].reverse().map((p) => {
              const salva = motor.jaSalvo('palavra', p.termo);
              const b = h('button.c-chip', { type: 'button', 'data-salva': salva ? '1' : '0', 'aria-label': `${p.termo}${salva ? ', salva' : ''}: ver significado`, html: (salva ? icone('ok') : '') + `<span lang="en"></span>` });
              b.querySelector('span').textContent = p.termo;
              b.addEventListener('click', () => ctx.abrirPalavra(p, b));
              return h('li', {}, b);
            })
            : [h('li.c-palavras-vazio', {}, 'As palavras que talvez você não conheça aparecem aqui.')]));
        }
      }

      window.__frasyExtras = {
        coluna: { tamanho: [320, 560], preparar() { ctx.definir('tema', 'claro'); motor.forcar('aoVivo'); setTimeout(() => motor.congelar(true), 300); } },
        voltar: {
          tamanho: [480, 270],
          preparar() { ctx.definir('tema', 'escuro'); motor.forcar('aoVivo'); setTimeout(() => { motor.congelar(true); rever(-1); rever(-1); }, 300); },
        },
      };

      return {
        render(tipo) {
          if (tipo === 'cenario') { cores.clear(); revendo = null; }
          if (tipo === 'estado' && motor.estado !== 'ativa' && motor.estado !== 'pausada') revendo = null;
          render(tipo);
        },
        rever: () => rever(-1),
        salvarFrase,
        fechar: () => { if (revendo == null) return false; revendo = null; render('rever'); return true; },
      };
    },
  };
})();
