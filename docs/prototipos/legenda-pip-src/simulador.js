// SIMULADOR DA LEGENDA AO VIVO (comum aos protótipos A, B e C).
// Imita o que o app recebe de verdade: frases parciais em minúsculas e sem pontuação que se corrigem
// ("trend" vira "train" duas palavras depois), a frase final com pontuação, a tradução chegando com
// atraso, troca de falante, silêncios, frase muito longa e palavras que a pessoa talvez não conheça.
// Tudo roda num relógio virtual (passo de 50 ms) para que pausar congele tudo, inclusive traduções.
// Nada sai para a rede: nenhuma chamada a provedor de IA.

(function () {
  'use strict';

  // ---------- Roteiros ----------
  // f: quem fala; en: o áudio (inglês); pt: a tradução; antes: silêncio antes (ms);
  // novas: [termo, significado] que a pessoa talvez não conheça; troca: [certa, ouvida-errado];
  // paraVoce: a fala pede resposta de quem usa o Frasy (chamadas); respostas: [inglês, português].
  const CENARIOS = {
    chamada: {
      nome: 'Chamada de vídeo',
      curto: 'Chamada',
      ritmo: 165,
      voce: 'Bia',
      falas: [
        { f: 'Maya', antes: 700, en: "Okay, let's get started. Can everyone hear me?", pt: 'Certo, vamos começar. Todo mundo está me ouvindo?' },
        { f: 'Jordan', antes: 350, en: 'Yep, loud and clear.', pt: 'Sim, alto e claro.', novas: [['loud and clear', 'perfeitamente, ouvindo bem']] },
        { f: 'Priya', antes: 500, en: "Sorry, I'm running a bit late, my train got delayed.", pt: 'Desculpa, estou um pouco atrasada, meu trem atrasou.', troca: ['train', 'trend'], novas: [['delayed', 'atrasado']] },
        { f: 'Maya', antes: 400, en: 'No worries. So, the main thing today is the deadline for the science fair project.', pt: 'Tranquilo. Então, o principal hoje é o prazo do projeto da feira de ciências.', troca: ['fair', 'fare'], novas: [['deadline', 'prazo final'], ['science fair', 'feira de ciências']] },
        { f: 'Jordan', antes: 300, en: 'I think we should push it to next Friday, honestly.', pt: 'Acho que a gente devia adiar para a próxima sexta, sinceramente.', troca: ['should', 'shoot'], novas: [['push it', 'adiar (neste contexto)']] },
        {
          f: 'Maya', antes: 450, en: 'Bia, what do you think? Does Friday work for you?', pt: 'Bia, o que você acha? Sexta funciona pra você?', paraVoce: true,
          respostas: [['Friday works for me.', 'Sexta funciona pra mim.'], ['Could we do Thursday instead?', 'Pode ser na quinta?'], ['Sorry, can you repeat that?', 'Desculpa, pode repetir?']],
        },
        { f: 'Priya', antes: 3800, en: "Friday's fine. I'll handle the slides and the bibliography.", pt: 'Sexta está ótimo. Eu cuido dos slides e da bibliografia.', novas: [['handle', 'cuidar de'], ['bibliography', 'bibliografia, lista de fontes']] },
        { f: 'Jordan', antes: 250, en: "Cool, I'll set up a shared doc and send the link in the chat.", pt: 'Beleza, eu crio um documento compartilhado e mando o link no chat.', novas: [['set up', 'criar, preparar']] },
        { f: 'Maya', antes: 200, en: "Perfect. Let's wrap up then, thanks everyone!", pt: 'Perfeito. Vamos encerrar então, valeu, gente!', novas: [['wrap up', 'encerrar']] },
      ],
    },
    filme: {
      nome: 'Filme ou série',
      curto: 'Filme',
      ritmo: 230,
      falas: [
        { f: 'Nora', antes: 1600, en: 'You came back.', pt: 'Você voltou.' },
        { f: 'Theo', antes: 1400, en: 'I never really left.', pt: 'Eu nunca fui embora de verdade.' },
        { f: 'Nora', antes: 4200, en: "Don't. You don't get to say that after three years of silence.", pt: 'Não. Você não tem o direito de dizer isso depois de três anos de silêncio.', novas: [['get to', 'ter o direito de']] },
        {
          f: 'Theo', antes: 1800,
          en: 'I know I owe you an explanation, and I know that whatever I say right now is going to sound like an excuse, but I need you to hear me out, because the reason I left has nothing to do with you and everything to do with what happened that night at the lighthouse.',
          pt: 'Eu sei que te devo uma explicação, e sei que qualquer coisa que eu disser agora vai soar como desculpa, mas preciso que você me escute até o fim, porque o motivo de eu ter ido embora não tem nada a ver com você e tudo a ver com o que aconteceu naquela noite no farol.',
          troca: ['excuse', 'excuses'], novas: [['owe', 'dever (algo a alguém)'], ['hear me out', 'me ouvir até o fim'], ['lighthouse', 'farol']],
        },
        { f: 'Nora', antes: 5000, en: 'Then tell me. Tell me everything.', pt: 'Então me conta. Me conta tudo.' },
        { f: 'Theo', antes: 1300, en: "Not here. Somebody's listening.", pt: 'Aqui não. Tem alguém escutando.', troca: ["somebody's", 'some bodies'] },
      ],
    },
    jogo: {
      nome: 'Jogo online',
      curto: 'Jogo',
      ritmo: 140,
      falas: [
        { f: 'Kai', antes: 600, en: 'Two on the left, near the bridge!', pt: 'Dois na esquerda, perto da ponte!' },
        { f: 'Rin', antes: 250, en: "Rotate to B, they're stacking A.", pt: 'Vai pro B, eles estão se juntando no A.', troca: ['rotate', 'rotates'], novas: [['rotate', 'mudar de posição'], ['stacking', 'se juntando num lugar']] },
        { f: 'Kai', antes: 1800, en: "I'm low, cover me.", pt: 'Tô com pouca vida, me cobre.', novas: [['low', 'com pouca vida (no jogo)'], ['cover me', 'me dá cobertura']] },
        { f: 'Rin', antes: 300, en: 'Got it. Reloading.', pt: 'Beleza. Recarregando.', novas: [['reloading', 'recarregando']] },
        { f: 'Kai', antes: 3200, en: 'Nice one! GG, that was clutch.', pt: 'Boa! GG, essa foi decisiva.', novas: [['clutch', 'decisiva, na hora difícil']] },
      ],
    },
    aula: {
      nome: 'Aula ou podcast',
      curto: 'Aula',
      ritmo: 250,
      falas: [
        { f: 'Sam', antes: 900, en: 'Welcome back to Curious Minds, the podcast where we take big ideas and make them small enough to carry around.', pt: 'Bem-vindos de volta ao Curious Minds, o podcast em que pegamos ideias grandes e deixamos pequenas o bastante para levar com a gente.', novas: [['carry around', 'levar consigo']] },
        { f: 'Dra. Lewis', antes: 900, en: 'Thanks for having me. So today I want to talk about how memory actually works, because most of us have it completely backwards.', pt: 'Obrigada pelo convite. Hoje quero falar de como a memória funciona de verdade, porque a maioria de nós entende tudo ao contrário.', novas: [['backwards', 'ao contrário']] },
        {
          f: 'Dra. Lewis', antes: 700,
          en: 'When you review something right before you forget it, your brain has to work a little harder to retrieve it, and that effort is precisely what makes the memory stronger and more durable over time.',
          pt: 'Quando você revisa algo logo antes de esquecer, o cérebro precisa se esforçar um pouco mais para recuperar a informação, e é justamente esse esforço que deixa a memória mais forte e duradoura com o tempo.',
          troca: ['retrieve', 'receive'], novas: [['retrieve', 'recuperar, buscar na memória'], ['durable', 'duradouro']],
        },
        { f: 'Sam', antes: 3200, en: 'So forgetting is actually part of learning?', pt: 'Então esquecer faz parte de aprender?' },
        { f: 'Dra. Lewis', antes: 600, en: 'Exactly. Spaced repetition is basically scheduling those moments of almost forgetting.', pt: 'Exatamente. A repetição espaçada é basicamente agendar esses momentos de quase esquecer.', novas: [['spaced repetition', 'repetição espaçada'], ['scheduling', 'agendar']] },
      ],
    },
  };

  const PASSO = 50;
  const limpar = (p) => p.toLowerCase().replace(/[.,!?;:"]/g, '');

  function criarMotor() {
    const m = {
      estado: 'parada', // parada | permissao | ativa | pausada | erro
      erro: null, // 'permissao' | 'sem-audio'
      online: true,
      falando: false,
      nivel: 0, // 0..1, para medidores
      silencioDesde: 0,
      relogio: 0,
      cenarioId: 'chamada',
      falas: [],
      salvos: [],
      sim: { negarPermissao: false, semAudio: false },
      segurar: false, // demonstração "ouvindo sem fala": ninguém fala
      congelado: false,
    };
    let fila = [];
    let indice = 0;
    let seq = 0;
    let timer = null;
    let esperaPermissao = null;
    const ouvintes = new Set();

    const emitir = (tipo, dado) => ouvintes.forEach((fn) => fn(tipo, dado, m));
    m.assinar = (fn) => (ouvintes.add(fn), () => ouvintes.delete(fn));
    m.cenario = () => CENARIOS[m.cenarioId];
    m.cenarios = CENARIOS;

    function planejarProxima() {
      const c = m.cenario();
      const linha = c.falas[indice % c.falas.length];
      indice++;
      const id = ++seq;
      let t = m.relogio + (linha.antes ?? 600);
      const palavras = linha.en.split(' ');
      const certa = linha.troca ? limpar(linha.troca[0]) : null;
      fila.push({ em: t, tipo: 'inicio', id, linha });
      for (let k = 1; k <= palavras.length; k++) {
        t += c.ritmo * (0.7 + Math.random() * 0.6);
        // A palavra trocada aparece errada até duas palavras depois dela (é assim que o STT erra e conserta).
        const parcial = palavras.slice(0, k).map((p, i) => {
          const l = limpar(p);
          return certa && l === certa && k - i <= 2 ? linha.troca[1] : l;
        });
        fila.push({ em: t, tipo: 'parcial', id, texto: parcial.join(' ') });
      }
      t += 380;
      fila.push({ em: t, tipo: 'final', id });
      fila.push({ em: t + 450 + palavras.length * 22 + Math.random() * 500, tipo: 'traducao', id });
      fila.push({ em: t + 1, tipo: 'proxima' });
      fila.sort((a, b) => a.em - b.em);
    }

    function aplicar(ev) {
      const fala = m.falas.find((f) => f.id === ev.id);
      switch (ev.tipo) {
        case 'inicio': {
          const l = ev.linha;
          m.falas.push({
            id: ev.id, falante: l.f, original: '', final: false, traducao: null, pendente: false,
            t: m.relogio, paraVoce: !!l.paraVoce, respostas: l.respostas || null, novas: l.novas || [],
            corrigida: null, _linha: l,
          });
          if (m.falas.length > 60) m.falas.shift();
          m.falando = true;
          emitir('inicio', m.falas[m.falas.length - 1]);
          break;
        }
        case 'parcial': {
          if (!fala) return;
          const antes = fala.original.split(' ');
          const agora = ev.texto.split(' ');
          // Registra a palavra que acabou de ser corrigida (a UI pode mostrar o conserto).
          fala.corrigida = null;
          antes.forEach((p, i) => { if (p && agora[i] && agora[i] !== p) fala.corrigida = i; });
          fala.original = ev.texto;
          emitir('parcial', fala);
          break;
        }
        case 'final': {
          if (!fala) return;
          fala.original = fala._linha.en;
          fala.final = true;
          fala.corrigida = null;
          m.falando = false;
          m.silencioDesde = m.relogio;
          emitir('final', fala);
          break;
        }
        case 'traducao': {
          if (!fala) return;
          if (!m.online) { fala.pendente = true; emitir('pendente', fala); return; }
          fala.traducao = fala._linha.pt;
          emitir('traducao', fala);
          break;
        }
        case 'proxima':
          if (!m.segurar) planejarProxima();
          else m._precisaProxima = true;
          break;
      }
    }

    function tique() {
      if (m.estado !== 'ativa' || m.congelado) return;
      m.relogio += PASSO;
      while (fila.length && fila[0].em <= m.relogio) aplicar(fila.shift());
      const alvo = m.falando ? 0.35 + Math.random() * 0.65 : 0.04 + Math.random() * 0.05;
      m.nivel += (alvo - m.nivel) * 0.5;
      emitir('tique');
    }

    function mudar(estado, erro = null) {
      m.estado = estado;
      m.erro = erro;
      if (estado !== 'ativa') { m.falando = false; m.nivel = 0; }
      emitir('estado');
    }

    m.iniciar = () => {
      if (m.estado === 'ativa' || m.estado === 'permissao') return;
      clearTimeout(esperaPermissao);
      mudar('permissao');
      esperaPermissao = setTimeout(() => {
        if (m.estado !== 'permissao') return;
        if (m.sim.negarPermissao) return mudar('erro', 'permissao');
        comecar();
        if (m.sim.semAudio) esperaPermissao = setTimeout(() => m.estado === 'ativa' && mudar('erro', 'sem-audio'), 2200);
      }, 1500);
    };
    function comecar() {
      fila = [];
      m.silencioDesde = m.relogio;
      mudar('ativa');
      planejarProxima();
      if (!timer) timer = setInterval(tique, PASSO);
    }
    m.pausar = () => { if (m.estado === 'ativa') mudar('pausada'); };
    m.retomar = () => { if (m.estado === 'pausada') mudar('ativa'); };
    m.alternarPausa = () => {
      if (m.estado === 'ativa') m.pausar();
      else if (m.estado === 'pausada') m.retomar();
      else if (m.estado === 'parada' || m.estado === 'erro') m.iniciar();
    };
    m.parar = () => {
      clearTimeout(esperaPermissao);
      fila = [];
      mudar('parada');
    };
    m.cancelar = m.parar;
    m.tentarDeNovo = () => { m.estado = 'parada'; m.iniciar(); };

    m.definirCenario = (id) => {
      if (!CENARIOS[id] || id === m.cenarioId) return;
      m.cenarioId = id;
      m.falas = [];
      indice = 0;
      fila = [];
      if (m.estado === 'ativa' || m.estado === 'pausada') planejarProxima();
      emitir('cenario');
    };
    m.definirOnline = (on) => {
      m.online = on;
      if (on) m.falas.forEach((f) => { if (f.pendente) { f.pendente = false; f.traducao = f._linha.pt; } });
      emitir('online');
    };
    m.definirSimulacao = (k, v) => { m.sim[k] = v; };

    // ---------- Aprender ----------
    const chave = (tipo, texto) => tipo + ':' + texto.toLowerCase();
    m.jaSalvo = (tipo, texto) => m.salvos.some((s) => s.chave === chave(tipo, texto));
    m.salvar = (tipo, texto, extra = {}) => {
      if (m.jaSalvo(tipo, texto)) return false;
      m.salvos.push({ chave: chave(tipo, texto), tipo, texto, ...extra });
      emitir('salvo', { tipo, texto });
      return true;
    };

    // Quebra a frase final em pedaços: texto comum e termos "novos" (tocáveis).
    m.pedacos = (fala) => {
      const texto = fala.original;
      if (!fala.final || !fala.novas.length) return [{ texto }];
      const achados = [];
      fala.novas.forEach(([termo, sig]) => {
        const i = texto.toLowerCase().indexOf(termo.toLowerCase());
        if (i >= 0 && !achados.some((a) => i < a.fim && i + termo.length > a.ini)) achados.push({ ini: i, fim: i + termo.length, termo, sig });
      });
      achados.sort((a, b) => a.ini - b.ini);
      const out = [];
      let p = 0;
      achados.forEach((a) => {
        if (a.ini > p) out.push({ texto: texto.slice(p, a.ini) });
        out.push({ texto: texto.slice(a.ini, a.fim), termo: a.termo, sig: a.sig });
        p = a.fim;
      });
      if (p < texto.length) out.push({ texto: texto.slice(p) });
      return out;
    };

    // ---------- Demonstração: força um estado (botões da página e screenshots) ----------
    m.forcar = (estado) => {
      clearTimeout(esperaPermissao);
      m.segurar = false;
      m.congelado = false;
      switch (estado) {
        case 'parada': m.parar(); break;
        case 'permissao': fila = []; mudar('permissao'); break;
        case 'ouvindo':
          m.falas = [];
          fila = [];
          m.segurar = true;
          if (!timer) timer = setInterval(tique, PASSO);
          m.silencioDesde = m.relogio - 5000;
          mudar('ativa');
          break;
        case 'aoVivo':
        case 'pausada':
        case 'semConexao': {
          preencher(estado === 'semConexao');
          if (!timer) timer = setInterval(tique, PASSO);
          mudar(estado === 'pausada' ? 'pausada' : 'ativa');
          if (estado === 'semConexao') m.definirOnline(false);
          break;
        }
        case 'erroPermissao': fila = []; mudar('erro', 'permissao'); break;
        case 'erroSemAudio': fila = []; mudar('erro', 'sem-audio'); break;
      }
      if (estado !== 'semConexao' && !m.online) m.definirOnline(true);
    };
    m.congelar = (v) => { m.congelado = v; emitir('estado'); };
    m.continuarDepoisDeSegurar = () => {
      m.segurar = false;
      if (m._precisaProxima || !fila.length) { m._precisaProxima = false; planejarProxima(); }
    };

    // Monta um histórico pronto (3 falas traduzidas) e deixa a 4ª no meio, parcial com correção.
    function preencher(semRede) {
      const c = m.cenario();
      fila = [];
      m.falas = [];
      indice = 0;
      const n = Math.min(4, c.falas.length - 1);
      for (let i = 0; i < n; i++) {
        const l = c.falas[i];
        const id = ++seq;
        m.falas.push({
          id, falante: l.f, original: l.en, final: true, traducao: semRede && i === n - 1 ? null : l.pt,
          pendente: semRede && i === n - 1, t: m.relogio - (n - i) * 4000, paraVoce: !!l.paraVoce,
          respostas: l.respostas || null, novas: l.novas || [], corrigida: null, _linha: l,
        });
      }
      indice = n;
      // A próxima fala começa já, para a imagem mostrar a parcial.
      const prox = c.falas[n];
      const id = ++seq;
      const ps = prox.en.split(' ');
      const k = Math.max(3, Math.ceil(ps.length * 0.55));
      const certa = prox.troca ? limpar(prox.troca[0]) : null;
      const parcial = ps.slice(0, k).map((p, i) => { const l = limpar(p); return certa && l === certa && k - i <= 2 ? prox.troca[1] : l; }).join(' ');
      m.falas.push({ id, falante: prox.f, original: parcial, final: false, traducao: null, pendente: false, t: m.relogio, paraVoce: !!prox.paraVoce, respostas: prox.respostas || null, novas: prox.novas || [], corrigida: null, _linha: prox });
      indice = n + 1;
      m.falando = true;
      m.nivel = 0.7;
      // Termina a parcial em andamento e segue o roteiro normalmente.
      let t = m.relogio;
      for (let j = k + 1; j <= ps.length; j++) {
        t += c.ritmo;
        fila.push({ em: t, tipo: 'parcial', id, texto: ps.slice(0, j).map(limpar).join(' ') });
      }
      fila.push({ em: t + 380, tipo: 'final', id });
      fila.push({ em: t + 900, tipo: 'traducao', id });
      fila.push({ em: t + 381, tipo: 'proxima' });
      fila.sort((a, b) => a.em - b.em);
      emitir('cenario');
    }

    // Segundos desde o começo (para "há 5 s").
    m.idade = (fala) => Math.max(0, Math.round((m.relogio - fala.t) / 1000));
    return m;
  }

  window.FrasySim = { criarMotor, CENARIOS };
})();
