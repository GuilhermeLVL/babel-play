// PROTÓTIPO A: FAIXA DE CINEMA.
// Só a frase de agora, grande, com a tradução embaixo; o resto some até alguém precisar.
// Quatro jeitos de ler (o "modo" segue o que está tocando, e dá para trocar no menu):
//   cinema   2 falas no máximo, centradas, a mais antiga esmaece; some depois de um silêncio longo
//   conversa 3 falas com o nome de quem fala, alinhadas à esquerda (chamadas)
//   jogo     1 fala, tradução primeiro, some sozinha depois de 3 s de silêncio (olhar rápido)
//   aula     todas as falas, rolando, para rever o que passou
// A frase longa rola para cima como legenda de TV: o fim fica sempre à vista, o começo esmaece.

(function () {
  'use strict';

  const MODOS = [
    ['cinema', 'Cinema'],
    ['conversa', 'Conversa'],
    ['jogo', 'Jogo'],
    ['aula', 'Aula'],
  ];
  const QUANTAS = { cinema: 2, conversa: 3, jogo: 1, aula: 60 };

  window.FrasyConceito = {
    id: 'a',
    nome: 'Faixa',
    temaInicial: 'escuro',
    modoInicial: 'conversa',
    modoPorCenario: { chamada: 'conversa', filme: 'cinema', jogo: 'jogo', aula: 'aula' },

    criar(ctx) {
      const { raiz, motor, h, icone, btnIcone } = ctx;
      let revendo = null; // id da fala que está sendo revista
      let seguirFim = true;

      // ---------- Esqueleto ----------
      const pulso = h('span.fx-pulso');
      const estadoTxt = h('span.a-estado-txt');
      const semRede = h('span.a-semrede', { html: icone('semRede'), hidden: true });
      const estado = h('div.a-estado', { role: 'status' }, pulso, semRede, estadoTxt);
      const bPausa = btnIcone('pausa', 'Pausar (Espaço)', () => motor.alternarPausa(), { 'data-acao': 'pausa' });
      const bRever = btnIcone('rever', 'Rever a última frase (←)', () => rever(), { 'data-acao': 'rever' });
      const bSalvar = btnIcone('salvar', 'Salvar a frase (S)', () => salvarFrase(), { 'data-acao': 'salvar-frase', class: 'fx-btn fx-btn--icone a-opcional' });
      const bIdioma = h('button.fx-btn.a-idioma.a-opcional', { type: 'button', 'data-acao': 'mostrar', onclick: () => ctx.cicloMostrar() });
      const bMenu = btnIcone('mais', 'Ajustes e atalhos', (e) => ctx.abrirMenu(e.currentTarget, extras), { 'data-acao': 'menu' });
      const ctrl = h('div.a-ctrl', { role: 'toolbar', 'aria-label': 'Controles da legenda' }, bPausa, bRever, bSalvar, bIdioma, bMenu);
      const barra = h('div.a-barra', {}, estado, ctrl);

      const falasEl = h('div.a-falas');
      const vazio = h('p.a-vazio', {}, h('span.a-ondas', { html: icone('ondas') }), h('span', {}, 'Ouvindo. Quando alguém falar, a legenda aparece aqui.'));
      const palco = h('div.a-palco', { role: 'region', 'aria-label': 'Legenda', 'data-rola': true }, vazio, falasEl);
      const pausaVeu = h('div.a-pausa', {},
        h('button.fx-btn.fx-btn--cheio', { type: 'button', 'data-acao': 'continuar', onclick: () => motor.retomar(), html: icone('play') + '<span>Continuar</span>' }),
        h('span.a-pausa-dica', {}, 'Pausada. Espaço continua.'));
      const revisao = h('div.a-revisao', { role: 'region', 'aria-label': 'Revendo uma frase' });
      const novoAbaixo = h('button.a-fim', { type: 'button', hidden: true, onclick: () => { seguirFim = true; palco.scrollTop = palco.scrollHeight; render('x'); }, html: icone('descer') + '<span>Ir para o agora</span>' });
      let cartazEl = null;
      let ultimoCartaz = '';

      raiz.append(palco, novoAbaixo, revisao, pausaVeu, barra);
      palco.addEventListener('scroll', () => {
        if (ctx.ajustes.modo !== 'aula') return;
        seguirFim = palco.scrollHeight - palco.scrollTop - palco.clientHeight < 24;
        novoAbaixo.hidden = seguirFim;
      });

      const extras = (redesenhar) => [
        h('div.fx-menu-linha', {}, h('span', {}, 'Jeito de ler'),
          h('div.fx-seg', { role: 'group', 'aria-label': 'Jeito de ler' },
            MODOS.map(([v, n]) => h('button.fx-btn', { type: 'button', 'aria-pressed': String(ctx.ajustes.modo === v), onclick: () => { ctx.definir('modo', v); redesenhar(); } }, n)))),
        h('div.fx-menu-linha', {}, h('button.fx-btn.fx-btn--linha', { type: 'button', style: { width: '100%' }, onclick: () => salvarFrase(), html: icone('salvar') + '<span>Salvar a frase de agora</span>' })),
      ];

      // ---------- Falas ----------
      const cache = new Map();
      function elFala(f) {
        let el = cache.get(f.id);
        if (!el) {
          el = h('div.a-fala', {}, h('span.a-quem'), h('p.a-orig', { lang: 'en' }), h('p.a-trad'));
          el._estado = '';
          cache.set(f.id, el);
        }
        const chave = [f.original, f.final, f.traducao, f.pendente, motor.online, motor.salvos.length].join('|');
        if (el._estado !== chave) {
          el._estado = chave;
          el.dataset.final = f.final ? '1' : '0';
          el.querySelector('.a-quem').textContent = f.falante;
          const orig = el.querySelector('.a-orig');
          if (f.final) ctx.textoTocavel(f, orig);
          else {
            const ps = f.original.split(' ');
            orig.replaceChildren(...ps.flatMap((p, i) => {
              const n = i === f.corrigida ? h('span.a-conserto', {}, p) : document.createTextNode(p);
              return i ? [document.createTextNode(' '), n] : [n];
            }), h('span.a-cursor', { 'aria-hidden': 'true' }));
          }
          const trad = el.querySelector('.a-trad');
          trad.dataset.vazia = f.traducao ? '0' : '1';
          if (f.traducao) trad.textContent = f.traducao;
          else if (f.pendente || (!motor.online && f.final)) trad.textContent = 'A tradução volta com a internet.';
          else trad.textContent = f.final ? 'traduzindo…' : '';
        }
        return el;
      }

      function visiveis() {
        const modo = ctx.ajustes.modo;
        const todas = motor.falas;
        return todas.slice(-QUANTAS[modo]);
      }

      function silencioLongo() {
        const ultima = motor.falas[motor.falas.length - 1];
        if (!ultima || !ultima.final || motor.falando || motor.estado !== 'ativa') return false;
        const s = motor.relogio - motor.silencioDesde;
        return ctx.ajustes.modo === 'jogo' ? s > 3500 : ctx.ajustes.modo === 'cinema' ? s > 6000 : false;
      }

      // ---------- Rever ----------
      function finais() { return motor.falas.filter((f) => f.final); }
      function rever(passo = -1) {
        const fs = finais();
        if (!fs.length) return ctx.aviso('Ainda não tem frase para rever');
        if (revendo == null) revendo = fs[fs.length - 1].id;
        else {
          const i = fs.findIndex((f) => f.id === revendo);
          const j = Math.max(0, Math.min(fs.length - 1, i + passo));
          revendo = fs[j].id;
        }
        render('rever');
        revisao.querySelector('[data-acao="ao-vivo"]')?.focus();
      }
      function sairDaRevisao() { if (revendo == null) return false; revendo = null; render('rever'); bRever.focus(); return true; }
      function desenharRevisao() {
        const fs = finais();
        const i = fs.findIndex((f) => f.id === revendo);
        const f = fs[i];
        if (!f) { revendo = null; return; }
        const orig = h('p.a-orig', { lang: 'en' });
        ctx.textoTocavel(f, orig);
        const atual = motor.falas[motor.falas.length - 1];
        revisao.replaceChildren(
          h('div.a-rev-topo', {},
            h('span.a-rev-rot', {}, `Revendo ${f.falante}, há ${motor.idade(f)} s`),
            h('span.a-rev-nav', {},
              btnIcone('anterior', 'Frase anterior', () => rever(-1), { disabled: i === 0 }),
              btnIcone('proxima', 'Frase seguinte', () => rever(1), { disabled: i === fs.length - 1 }))),
          h('div.a-rev-texto', {}, orig, f.traducao ? h('p.a-trad', {}, f.traducao) : null),
          h('div.a-rev-acoes', {},
            h('button.fx-btn.fx-btn--linha', { type: 'button', onclick: () => ctx.salvarFrase(f), html: icone(motor.jaSalvo('frase', f.original) ? 'salvo' : 'salvar') + '<span>Salvar</span>' }),
            h('button.fx-btn.fx-btn--cheio', { type: 'button', 'data-acao': 'ao-vivo', onclick: sairDaRevisao }, 'Voltar ao vivo')),
          atual && atual !== f ? h('p.a-rev-vivo', { 'aria-hidden': 'true' }, h('span.fx-pulso', { 'data-vivo': motor.falando ? '' : null }), ' ', atual.original) : null,
        );
      }

      function salvarFrase() {
        const fs = finais();
        const f = revendo != null ? fs.find((x) => x.id === revendo) : fs[fs.length - 1];
        ctx.salvarFrase(f);
      }

      // ---------- Render ----------
      function render(tipo) {
        const e = motor.estado;
        raiz.dataset.estado = e;
        // Cartaz dos estados sem legenda (parada, permissão, erros): sempre com a ação à vista.
        const chaveCartaz = e + (motor.erro || '');
        if (chaveCartaz !== ultimoCartaz) {
          ultimoCartaz = chaveCartaz;
          const novo = ctx.cartaz();
          if (cartazEl) cartazEl.remove();
          cartazEl = novo;
          if (novo) raiz.insertBefore(novo, barra);
        }
        // Estado na barra.
        const vivo = e === 'ativa';
        pulso.toggleAttribute('data-vivo', vivo && motor.falando);
        let t = '';
        if (e === 'ativa') t = !motor.online ? 'Sem internet' : motor.falando ? 'Ao vivo' : 'Ouvindo';
        else if (e === 'pausada') t = 'Pausada';
        else if (e === 'permissao') t = 'Esperando';
        else if (e === 'erro') t = 'Parada';
        else t = 'Parada';
        estadoTxt.textContent = t;
        estado.dataset.tom = !motor.online && vivo ? 'aviso' : e === 'erro' ? 'erro' : vivo ? 'vivo' : 'calmo';
        semRede.hidden = !(!motor.online && vivo);
        pulso.hidden = !semRede.hidden;
        bPausa.innerHTML = icone(e === 'ativa' ? 'pausa' : 'play');
        bPausa.setAttribute('aria-label', e === 'ativa' ? 'Pausar (Espaço)' : e === 'pausada' ? 'Continuar (Espaço)' : 'Começar a ouvir');
        bPausa.title = bPausa.getAttribute('aria-label');
        const nomes = { ambas: 'EN + PT', original: 'EN', traducao: 'PT' };
        bIdioma.innerHTML = icone('idiomas') + `<span>${nomes[ctx.ajustes.mostrar]}</span>`;
        bIdioma.setAttribute('aria-label', `Mostrando ${ctx.MOSTRAR.find(([k]) => k === ctx.ajustes.mostrar)[1].toLowerCase()}. Trocar (T)`);
        const atual = finais().slice(-1)[0];
        const salva = atual && motor.jaSalvo('frase', atual.original);
        bSalvar.innerHTML = icone(salva ? 'salvo' : 'salvar');
        ctrl.hidden = !(e === 'ativa' || e === 'pausada');
        if (tipo === 'tique' && !motor.falando && !silencioMudou()) return;

        // Falas.
        const temLegenda = e === 'ativa' || e === 'pausada';
        palco.hidden = !temLegenda;
        const vs = temLegenda ? visiveis() : [];
        vazio.hidden = !(temLegenda && vs.length === 0);
        const els = vs.map((f, i) => {
          const el = elFala(f);
          const ant = vs[i - 1];
          el.dataset.troca = ant && ant.falante !== f.falante ? '1' : '0';
          el.dataset.antiga = i < vs.length - 1 ? '1' : '0';
          return el;
        });
        const mesmos = els.length === falasEl.children.length && els.every((el, i) => falasEl.children[i] === el);
        if (!mesmos) falasEl.replaceChildren(...els);
        if (cache.size > 80) for (const k of cache.keys()) { if (!vs.some((f) => f.id === k)) cache.delete(k); if (cache.size < 60) break; }
        raiz.toggleAttribute('data-silencio', silencioLongo());
        if (ctx.ajustes.modo === 'aula' && seguirFim) palco.scrollTop = palco.scrollHeight;
        if (ctx.ajustes.modo !== 'aula') novoAbaixo.hidden = true;

        pausaVeu.hidden = e !== 'pausada' || revendo != null;
        revisao.hidden = revendo == null || !temLegenda;
        if (!revisao.hidden) desenharRevisao();
        raiz.toggleAttribute('data-revendo', !revisao.hidden);
      }
      let ultimoSilencio = false;
      function silencioMudou() {
        const s = silencioLongo();
        const mudou = s !== ultimoSilencio;
        ultimoSilencio = s;
        return mudou;
      }

      return {
        render(tipo) {
          if (tipo === 'cenario' || tipo === 'estado') { if (tipo === 'cenario') revendo = null; seguirFim = true; }
          render(tipo);
        },
        rever: () => rever(-1),
        salvarFrase,
        fechar: sairDaRevisao,
        extrasDoMenu: extras,
      };
    },
  };
})();
