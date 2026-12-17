// PROTÓTIPO B: CONVERSA.
// A legenda vira uma transcrição rolável, separada por quem fala (cor e inicial por pessoa).
// Feita para chamadas e aulas: dá para subir e reler sem perder o que está acontecendo
// ("3 novas" leva de volta), voltar 10 segundos, salvar frase por frase e, quando alguém
// pergunta algo para você, ver ideias curtas de resposta em inglês (copiar e falar/colar).
// Na janela pequena vira "mini conversa": só as últimas falas, controles por cima ao passar o mouse.

(function () {
  'use strict';

  window.FrasyConceito = {
    id: 'b',
    nome: 'Conversa',
    temaInicial: 'claro',

    criar(ctx) {
      const { raiz, motor, h, icone, btnIcone } = ctx;
      let seguir = true;
      let novas = 0;
      let realce = null; // ids realçados por "voltar 10 s"
      const ideiasFechadas = new Set();
      const cores = new Map();
      const cor = (nome) => { if (!cores.has(nome)) cores.set(nome, cores.size % 4); return cores.get(nome); };

      // ---------- Esqueleto ----------
      const pulso = h('span.fx-pulso');
      const estadoTxt = h('span.b-estado-txt');
      const cenaTxt = h('span.b-cena');
      const estado = h('div.b-estado', { role: 'status' }, pulso, estadoTxt, cenaTxt);
      const segMostrar = h('div.fx-seg.b-mostrar', { role: 'group', 'aria-label': 'Mostrar' });
      const bMenu = btnIcone('mais', 'Ajustes e atalhos', (e) => ctx.abrirMenu(e.currentTarget), { 'data-acao': 'menu' });
      const topo = h('header.b-topo', {}, estado, h('div.b-topo-dir', {}, segMostrar, bMenu));

      const log = h('div.b-log', { role: 'log', 'aria-label': 'Conversa transcrita', tabindex: '0' });
      const lista = h('ol.b-lista');
      const vazio = h('p.b-vazio', {}, h('span.b-ondas', { html: icone('ondas') }), h('span', {}, 'Ouvindo. As falas aparecem aqui, separadas por quem fala.'));
      log.append(vazio, lista);

      const pilula = h('button.b-novas', { type: 'button', hidden: true, onclick: () => irProAgora() });
      const faixa = h('div.b-faixa', { role: 'status' });
      const ideias = h('section.b-ideias', { 'aria-label': 'Ideias de resposta', hidden: true });

      const bPausa = h('button.fx-btn.b-pausa', { type: 'button', 'data-acao': 'pausa', onclick: () => motor.alternarPausa() });
      const bVoltar = h('button.fx-btn', { type: 'button', 'data-acao': 'rever', 'aria-label': 'Voltar 10 segundos (←)', title: 'Voltar 10 segundos (←)', onclick: () => voltar10(), html: icone('rever') + '<span class="b-rot">10 s</span>' });
      const bSalvar = h('button.fx-btn', { type: 'button', 'data-acao': 'salvar-frase', 'aria-label': 'Salvar a última frase (S)', title: 'Salvar a última frase (S)', onclick: () => salvarUltima(), html: icone('salvar') + '<span class="b-rot">Salvar</span>' });
      const bMenu2 = btnIcone('mais', 'Ajustes e atalhos', (e) => ctx.abrirMenu(e.currentTarget), { 'data-acao': 'menu', class: 'fx-btn fx-btn--icone b-menu-mini' });
      const pe = h('footer.b-pe', { role: 'toolbar', 'aria-label': 'Controles da legenda' }, bPausa, bVoltar, bSalvar, bMenu2);
      let cartazEl = null;
      let ultimoCartaz = '';

      raiz.append(topo, log, pilula, faixa, ideias, pe);

      log.addEventListener('scroll', () => {
        const perto = log.scrollHeight - log.scrollTop - log.clientHeight < 28;
        if (perto && !seguir) { seguir = true; novas = 0; realce = null; marcarRealce(); }
        else if (!perto) seguir = false;
        atualizarPilula();
      });

      function irProAgora() {
        seguir = true;
        novas = 0;
        realce = null;
        marcarRealce();
        log.scrollTop = log.scrollHeight;
        atualizarPilula();
      }
      function atualizarPilula() {
        pilula.hidden = seguir || !(motor.estado === 'ativa' || motor.estado === 'pausada');
        pilula.innerHTML = icone('descer') + `<span>${novas ? (novas === 1 ? '1 nova' : `${novas} novas`) : 'Voltar ao agora'}</span>`;
      }

      // ---------- Voltar 10 s ----------
      function voltar10() {
        const alvo = motor.falas.filter((f) => motor.idade(f) <= 10);
        const lista10 = alvo.length ? alvo : motor.falas.slice(-1);
        if (!lista10.length) return ctx.aviso('Ainda não tem fala para rever');
        realce = new Set(lista10.map((f) => f.id));
        marcarRealce();
        const el = cache.get(lista10[0].id);
        seguir = false;
        if (el) { log.scrollTop = el.offsetTop - 6; el.focus({ preventScroll: true }); }
        atualizarPilula();
      }
      function marcarRealce() {
        cache.forEach((el, id) => el.toggleAttribute('data-realce', !!(realce && realce.has(id))));
      }
      function salvarUltima() {
        const fs = motor.falas.filter((f) => f.final);
        ctx.salvarFrase(fs[fs.length - 1]);
      }

      // ---------- Falas ----------
      const cache = new Map();
      function elFala(f) {
        let el = cache.get(f.id);
        if (!el) {
          const bSalvaFrase = h('button.fx-btn.fx-btn--icone.b-salva', { type: 'button', onclick: () => ctx.salvarFrase(f) });
          el = h('li.b-fala', { tabindex: '-1' },
            h('div.b-quem', {}, h('span.b-ini', { 'aria-hidden': 'true' }), h('span.b-nome'), h('span.b-idade')),
            h('div.b-corpo', {}, h('p.b-orig', { lang: 'en' }), h('p.b-trad')),
            bSalvaFrase);
          el._estado = '';
          cache.set(f.id, el);
        }
        const salva = motor.jaSalvo('frase', f.original);
        const chave = [f.original, f.final, f.traducao, f.pendente, motor.online, salva, motor.salvos.length].join('|');
        el.dataset.cor = cor(f.falante);
        if (el._estado !== chave) {
          el._estado = chave;
          el.dataset.final = f.final ? '1' : '0';
          el.toggleAttribute('data-pra-voce', f.paraVoce && f.final);
          el.querySelector('.b-ini').textContent = f.falante.replace(/^Dra?\. /, '').slice(0, 1);
          el.querySelector('.b-nome').textContent = f.falante;
          const orig = el.querySelector('.b-orig');
          if (f.final) ctx.textoTocavel(f, orig);
          else {
            const ps = f.original.split(' ');
            orig.replaceChildren(...ps.flatMap((p, i) => {
              const n = i === f.corrigida ? h('span.b-conserto', {}, p) : document.createTextNode(p);
              return i ? [document.createTextNode(' '), n] : [n];
            }), h('span.b-digitando', { 'aria-hidden': 'true' }, h('i'), h('i'), h('i')));
          }
          const trad = el.querySelector('.b-trad');
          trad.dataset.vazia = f.traducao ? '0' : '1';
          trad.textContent = f.traducao || (f.pendente || (!motor.online && f.final) ? 'Tradução pendente: volta com a internet.' : f.final ? 'traduzindo…' : '');
          const b = el.querySelector('.b-salva');
          b.hidden = !f.final;
          b.innerHTML = icone(salva ? 'salvo' : 'salvar');
          b.setAttribute('aria-label', salva ? 'Frase salva' : 'Salvar esta frase');
          b.title = b.getAttribute('aria-label');
          b.setAttribute('aria-pressed', String(salva));
        }
        el.querySelector('.b-idade').textContent = f.final ? idade(f) : 'falando';
        return el;
      }
      const idade = (f) => { const s = motor.idade(f); return s < 5 ? 'agora' : s < 60 ? `há ${s} s` : `há ${Math.floor(s / 60)} min`; };

      // ---------- Ideias de resposta (só quando a fala é para você) ----------
      function desenharIdeias() {
        const f = [...motor.falas].reverse().find((x) => x.paraVoce && x.final && x.respostas);
        const recente = f && motor.idade(f) < 40 && !ideiasFechadas.has(f.id);
        ideias.hidden = !recente || !(motor.estado === 'ativa' || motor.estado === 'pausada');
        if (ideias.hidden || ideias._de === f.id) return;
        ideias._de = f.id;
        ideias.replaceChildren(
          h('div.b-ideias-topo', {},
            h('span.b-ideias-tit', {}, `${f.falante} perguntou para você`),
            btnIcone('fechar', 'Fechar ideias de resposta', () => { ideiasFechadas.add(f.id); desenharIdeias(); })),
          h('ul.b-ideias-lista', {}, f.respostas.map(([en, pt]) => h('li', {},
            h('button.b-ideia', {
              type: 'button', 'aria-label': `Copiar: ${en} (${pt})`,
              onclick: async () => {
                try { await navigator.clipboard.writeText(en); } catch (e) { /* sem área de transferência: tudo bem */ }
                ctx.aviso('Copiada. Cole no chat ou leia em voz alta.');
              },
            }, h('span.b-ideia-en', { lang: 'en' }, en), h('span.b-ideia-pt', {}, pt), h('span.b-ideia-ic', { html: icone('copiar') }))))));
      }

      // ---------- Render ----------
      let tiques = 0;
      function render(tipo) {
        const e = motor.estado;
        raiz.dataset.estado = e;
        const chaveCartaz = e + (motor.erro || '');
        if (chaveCartaz !== ultimoCartaz) {
          ultimoCartaz = chaveCartaz;
          const novo = ctx.cartaz();
          if (cartazEl) cartazEl.remove();
          cartazEl = novo;
          if (novo) raiz.append(novo);
        }
        const temLegenda = e === 'ativa' || e === 'pausada';
        if (tipo === 'tique') { if (++tiques % 20 && !motor.falando) return; }

        // Topo.
        pulso.toggleAttribute('data-vivo', e === 'ativa' && motor.falando);
        estadoTxt.textContent = e === 'ativa' ? (!motor.online ? 'Sem internet' : motor.falando ? 'Ao vivo' : 'Ouvindo') : e === 'pausada' ? 'Pausada' : e === 'permissao' ? 'Esperando' : 'Parada';
        estado.dataset.tom = e === 'ativa' ? (motor.online ? 'vivo' : 'aviso') : 'calmo';
        cenaTxt.textContent = motor.cenario().curto;
        segMostrar.replaceChildren(...[['original', 'EN'], ['traducao', 'PT'], ['ambas', 'EN+PT']].map(([v, n]) =>
          h('button.fx-btn', { type: 'button', 'aria-pressed': String(ctx.ajustes.mostrar === v), 'aria-label': { original: 'Só o original', traducao: 'Só a tradução', ambas: 'Original e tradução' }[v], onclick: () => ctx.definir('mostrar', v) }, n)));
        topo.hidden = !temLegenda;
        pe.hidden = !temLegenda;
        bPausa.innerHTML = icone(e === 'ativa' ? 'pausa' : 'play') + `<span class="b-rot">${e === 'ativa' ? 'Pausar' : 'Continuar'}</span>`;
        bPausa.setAttribute('aria-label', e === 'ativa' ? 'Pausar (Espaço)' : 'Continuar (Espaço)');
        bPausa.dataset.forte = e === 'pausada' ? '1' : '0';

        // Lista.
        log.hidden = !temLegenda;
        const fs = temLegenda ? motor.falas : [];
        vazio.hidden = !(temLegenda && !fs.length);
        const els = fs.map((f, i) => { const el = elFala(f); el.dataset.troca = !fs[i - 1] || fs[i - 1].falante !== f.falante ? '1' : '0'; el.dataset.ultima = i === fs.length - 1 ? '1' : '0'; return el; });
        const antes = lista.children.length;
        const mesmos = els.length === antes && els.every((el, i) => lista.children[i] === el);
        if (!mesmos) {
          if (!seguir && els.length > antes && antes) novas += els.length - antes;
          lista.replaceChildren(...els);
          marcarRealce();
        }
        if (seguir) log.scrollTop = log.scrollHeight;
        atualizarPilula();

        // Faixa de aviso: pausada ou sem internet.
        let aviso = null;
        if (e === 'pausada') aviso = h('div.b-faixa-in', {}, h('span', {}, 'Pausada. A conversa segue lá; aqui para de anotar. Espaço continua.'));
        else if (e === 'ativa' && !motor.online) aviso = h('div.b-faixa-in', { 'data-tom': 'aviso' }, h('span.b-faixa-ic', { html: icone('semRede') }), h('span', {}, 'Sem internet. A legenda segue; a tradução volta com a conexão.'));
        const chaveFaixa = e + motor.online;
        if (faixa._chave !== chaveFaixa) { faixa._chave = chaveFaixa; faixa.replaceChildren(...(aviso ? [aviso] : [])); }
        faixa.hidden = !aviso;
        desenharIdeias();
      }

      // Extras para a verificação automática: a pergunta "para você" com as ideias abertas.
      window.__frasyExtras = {
        ideias: {
          tamanho: [480, 270],
          preparar() {
            ctx.definir('tema', 'escuro');
            motor.congelar(false);
            const c = motor.cenarios.chamada;
            motor.falas.length = 0;
            [3, 4, 5].forEach((i, k) => {
              const l = c.falas[i];
              motor.falas.push({ id: 9000 + i, falante: l.f, original: l.en, final: true, traducao: l.pt, pendente: false, t: motor.relogio - (3 - k) * 3000, paraVoce: !!l.paraVoce, respostas: l.respostas || null, novas: l.novas || [], corrigida: null, _linha: l });
            });
            motor.congelar(true);
          },
        },
        mini: {
          tamanho: [300, 150],
          preparar() { ctx.definir('tema', 'claro'); motor.forcar('aoVivo'); setTimeout(() => motor.congelar(true), 300); },
        },
      };

      return {
        render(tipo) {
          if (tipo === 'cenario') { cache.clear(); cores.clear(); seguir = true; novas = 0; realce = null; }
          render(tipo);
        },
        rever: voltar10,
        salvarFrase: salvarUltima,
        fechar: () => { if (!seguir) { irProAgora(); return true; } return false; },
      };
    },
  };
})();
