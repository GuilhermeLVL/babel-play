import type { SchedulerType, VocabCard } from '../../types';
import { makeCloze } from '../learning/cloze';
import { byUrgency, isDueNow } from '../learning/due';
import { type HistoricoDoItem, ordenarPorMemoria } from '../learning/memoriaDeItens';
import { pistaDeJogo } from '../learning/pistaDeJogo';
import { avaliarCartao, chaveComparavel } from '../learning/quality';
import { baseLang, idiomaDoCartao } from '../texto/idioma';
import { memoDeTexto } from '../texto/memoDeTexto';
import { itensDaCorrente } from './shiritori';
import { digitavelNoTermo } from './termo';
import type { MinigameId, MinigameItem } from './types';
import { MINIGAMES } from './types';
import { entraNaGrade } from './wordsearch';

/**
 * DE ONDE VÊM OS ITENS DE UMA RODADA.
 *
 * Regra dura do projeto, que vale aqui também: **nada é inventado**. Se um cartão não tem
 * tradução nem frase de origem, não há pista honesta a mostrar — ele fica de fora da rodada em
 * vez de virar uma pergunta fabricada. Antes de gerar definição por IA, o jogo joga com menos
 * palavras (ou avisa que faltam).
 *
 * A pista é sempre a TRADUÇÃO (ou a frase real com lacuna). Nunca a própria palavra: pedir para
 * localizar uma palavra que está à vista é varredura visual, não recuperação de memória.
 *
 * E "ter tradução" NÃO BASTA — é o que se descobriu jogando. A tradução vem de fala capturada, e
 * fala capturada produz "Isso é", "rápida!!", "T-Lisa". Como definição de uma palavra a soletrar,
 * isso não ensina nada e faz o jogo parecer quebrado funcionando. Por isso todo cartão passa por
 * `avaliarCartao` (`core/learning/quality.ts`) antes de virar item.
 */

export interface BuildItemsOptions {
  scheduler?: SchedulerType;
  now?: number;
  /** Embaralhador injetável — o teste passa um determinístico. */
  shuffle?: <T>(xs: T[]) => T[];
  /** Teto de itens; sem isso vale o `maxItems` do jogo. */
  limit?: number;
  /**
   * Itens que acabaram de cair — vão para o FIM da fila, não para fora dela.
   *
   * É penalidade e não exclusão de propósito. Excluir esvaziaria a rodada num baralho pequeno (o
   * mínimo de vários jogos é 4), e um jogo que some ao clicar é pior que um item repetido. Aqui
   * eles só param de competir pelas primeiras posições.
   *
   * A urgência do FSRS continua mandando ENTRE DIAS — é assim que revisão espaçada funciona. O
   * que isto quebra é a repetição IMEDIATA: errou, a palavra venceu na hora, e voltava na rodada
   * seguinte, e na outra, indefinidamente.
   */
  evitar?: ReadonlySet<string>;
  /**
   * SELEÇÃO v2 (2026-08-28). Com `memoria` + `semente`, a ordem passa a ser a régua de
   * `ordenarPorMemoria`: errando (janela vencida) → vencidas → novas (cota 30%) → aprendendo →
   * firmes; leeches ficam de fora; embaralhamento com semente POR JOGO (rotação própria de cada
   * jogo no mesmo acervo). Sem os dois, vale o comportamento clássico (compatível com os testes).
   */
  memoria?: ReadonlyMap<string, HistoricoDoItem>;
  semente?: string;
  agora?: number;
  diaDe?: (ts: number) => number;
  /** Com memória: `evitar` vira EXCLUSÃO das que caíram nas últimas rodadas — com fallback para
   *  demoção quando excluir deixaria menos que o mínimo do jogo. */
  excluirEvitadas?: boolean;
  /** Só para medir "material de sobra, alfabeto não suportado" — ver `contagemComAlfabeto`. */
  ignorarRequisitos?: boolean;
}

/** Embaralhamento padrão (Fisher-Yates). Injetável para o teste ser determinístico. */
function embaralhar<T>(xs: T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * A pista honesta de um cartão: tradução, ou a frase real com lacuna. `null` = sem pista.
 *
 * A régua roda ANTES de aceitar a tradução. Quando ela reprova a tradução mas o cartão tem frase
 * de origem, ainda tentamos a lacuna: a frase real é material legítimo mesmo quando a tradução
 * saiu ruim — são dois defeitos independentes.
 */
export function promptFor(card: VocabCard): { prompt: string; clozed: boolean } | null {
  /* A resposta sai só destes cinco campos (os que `avaliarCartao` e a conta abaixo leem), então eles
     são a chave da memória. O saguão do Jogar pedia a pista do mesmo cartão uma vez por jogo (são 18),
     e de novo a cada passada: no build de produção, CPU 4×, a régua, a máscara e a lacuna somavam a
     maior parte dos 712 a 1.070 ms do gate. Cartão editado muda de texto, logo de chave. */
  const campos = [
    card.daAnki ? '1' : '0',
    card.srcLang ?? '',
    card.word ?? '',
    card.translation ?? '',
    card.sentence ?? '',
  ];
  // Texto que traz o próprio separador não tem chave segura: faz a conta direto.
  if (campos.some((c) => c.includes(SEPARADOR))) return pistaDoCartao(card);
  return pistaGuardada(campos.join(SEPARADOR));
}

/** Um caractere que não aparece em palavra, tradução nem frase: separa os campos de uma chave. */
const SEPARADOR = '\u0001';

/* O objeto guardado é devolvido como está e ninguém o altera (quem chama só lê `prompt` e `clozed`). */
const pistaGuardada = memoDeTexto((chave: string): { prompt: string; clozed: boolean } | null => {
  const [daAnki, srcLang, word, translation, sentence] = chave.split(SEPARADOR);
  return pistaDoCartao({ daAnki: daAnki === '1', srcLang, word, translation, sentence } as VocabCard);
});

/** A frase abre lacuna para esta palavra? Guardada pelo par: a Charada perguntava por cartão, por passada. */
const lacunaGuardada = memoDeTexto((chave: string): boolean => {
  const [frase, palavra] = chave.split(SEPARADOR);
  return !!makeCloze(frase, palavra);
});
function temLacuna(frase: string, palavra: string): boolean {
  if (frase.includes(SEPARADOR) || palavra.includes(SEPARADOR)) return !!makeCloze(frase, palavra);
  return lacunaGuardada(frase + SEPARADOR + palavra);
}

function pistaDoCartao(card: VocabCard): { prompt: string; clozed: boolean } | null {
  const veredito = avaliarCartao(card);
  // Defeito na PALAVRA (curta, ruído, gramatical) invalida o cartão inteiro; nenhuma pista salva.
  if (!veredito.serve && veredito.motivo !== 'pista-ruim' && veredito.motivo !== 'traducao-igual') return null;

  const traducao = (card.translation ?? '').trim();
  if (traducao && veredito.serve) {
    /* A PISTA NÃO PODE CONTER A RESPOSTA. Medido no acervo do dono: 100% dos versos do baralho
       "4000 Essential English Words" trazem a própria palavra ("To abandon something is to leave
       it forever"), porque o verso é DEFINIÇÃO no mesmo idioma, não tradução. Sem esta passagem,
       a Memória casava o par sozinha e o Duelo entregava a resposta no enunciado. Mascarar em vez
       de recusar mantém o material — e vira o exercício de definição-com-lacuna. Cartão cuja
       pista SÓ tinha a resposta (vira lacuna solitária) segue para a frase, abaixo. */
    const p = pistaDeJogo(card.word, traducao);
    const sobrouTexto = p.texto.replace(/———/g, '').replace(/[^\p{L}\p{N}]+/gu, '').length >= 2;
    /* `clozed` diz a PROCEDÊNCIA da pista (veio da frase falada, que é longa), não a aparência —
       é o que o caça-palavras usa logo abaixo para recusar parede de texto numa coluna estreita.
       Uma tradução mascarada continua sendo tradução: marcar `clozed` aqui derrubou o pool do
       caça-palavras de 2.228 para 3 no acervo do dono, pego na verificação em tela. */
    if (sobrouTexto) return { prompt: p.texto, clozed: false };
  }

  const frase = (card.sentence ?? '').trim();
  if (frase) {
    const cloze = makeCloze(frase, card.word);
    if (cloze?.prompt) return { prompt: cloze.prompt, clozed: true };
  }
  return null; // sem pista possível, o cartão sai da rodada
}

/**
 * Monta os itens de uma rodada. O blitz puxa os VENCIDOS por urgência (é o jogo da revisão);
 * os demais puxam do baralho embaralhado, priorizando quem está vencido.
 */
/* O teste de escrita sai do REQUISITO declarado, nao do nome do jogo. */
export function cabeNaEscrita(id: MinigameId): (palavra: string) => boolean {
  const escrita = MINIGAMES[id].requisitos?.escrita;
  if (escrita === 'teclado') return digitavelNoTermo;
  if (escrita === 'grade') return entraNaGrade;
  return () => true;
}

export function buildItems(gameId: MinigameId, cards: VocabCard[], opts: BuildItemsOptions = {}): MinigameItem[] {
  return itensDe(gameId, cards, opts, true);
}

/** Por quanto tempo a ordem do acervo vale para as próximas perguntas: o bastante para uma passada por todos os jogos. */
const ACERVO_VALE_MS = 250;
interface AcervoEmOrdem {
  scheduler: SchedulerType;
  em: number;
  tamanho: number;
  vencidos: VocabCard[];
  resto: VocabCard[];
}
const acervos = new WeakMap<VocabCard[], AcervoEmOrdem>();
/**
 * O acervo separado em vencidos (por urgência) e resto, UMA vez por passada. O saguão pergunta "dá para jogar?" para cada um dos
 * 21 jogos, e cada pergunta ordenava o baralho inteiro: com 600 cartões, entrar em Jogar travava a tela por 0,3 s.
 */
function acervoEmOrdem(cards: VocabCard[], scheduler: SchedulerType, now: number): AcervoEmOrdem {
  const pronto = acervos.get(cards);
  if (pronto?.scheduler === scheduler && pronto.tamanho === cards.length && Math.abs(now - pronto.em) < ACERVO_VALE_MS)
    return pronto;
  const novo: AcervoEmOrdem = {
    scheduler,
    em: now,
    tamanho: cards.length,
    vencidos: byUrgency(cards, scheduler, now),
    resto: cards.filter((c) => c.inDeck && !isDueNow(c, scheduler, now)),
  };
  acervos.set(cards, novo);
  return novo;
}

/**
 * `comAlternativas: false` é para quem só CONTA (`canPlay`, o gate do saguão): os itens saem os
 * mesmos, na mesma ordem e com os mesmos sorteios, só sem o campo `alternativas`. Montá-lo pede a
 * chave da tradução de TODOS os cartões do acervo, e o gate fazia isso uma vez por jogo para jogar o
 * campo fora (a contagem não depende dele).
 */
function itensDe(
  gameId: MinigameId,
  cards: VocabCard[],
  opts: BuildItemsOptions,
  comAlternativas: boolean,
): MinigameItem[] {
  const def = MINIGAMES[gameId];
  const scheduler = opts.scheduler ?? 'fsrs';
  const now = opts.now ?? Date.now();
  const shuffle = opts.shuffle ?? embaralhar;
  /* Shiritori monta um pool maior porque a corrente e escolhida DEPOIS: pedir 8 itens e perguntar
     se eles encadeiam quase nunca da corrente. */
  const limite = opts.limit ?? (gameId === 'shiritori' ? 60 : def.maxItems);

  // O gate já recusa alfabeto que o jogo não escreve; o builder recusa junto, para uma chamada
  // direta não montar rodada impossível (grade vazia, teclado que não digita a palavra).
  const cabe = cabeNaEscrita(gameId);
  const cabeNoJogo =
    !opts.ignorarRequisitos && MINIGAMES[gameId].requisitos?.alfabeto === 'latino'
      ? (c: VocabCard) => cabe(c.word ?? '')
      : () => true;
  const noBaralho = cards.filter((c) => c.inDeck && (c.word ?? '').trim() && cabeNoJogo(c));
  /* Quem só conta pergunta a mesma coisa sobre o mesmo acervo, jogo a jogo: a ordem sai de uma ordenação só (filtrar a lista
     já ordenada dá a mesma lista que ordenar a filtrada). */
  const doAcervo = !comAlternativas && opts.now === undefined ? acervoEmOrdem(cards, scheduler, now) : null;
  const entra = (c: VocabCard) => !!(c.word ?? '').trim() && cabeNoJogo(c);
  const vencidos = doAcervo ? doAcervo.vencidos.filter(entra) : byUrgency(noBaralho, scheduler, now);
  const resto = doAcervo ? doAcervo.resto.filter(entra) : noBaralho.filter((c) => !isDueNow(c, scheduler, now));

  /**
   * O DOC ACIMA ERA MENTIRA FORA DO DUELO, e o defeito estava numa única linha: a versão anterior
   * fazia `shuffle([...byUrgency(...), ...resto])` — o embaralhamento envolvia a concatenação
   * INTEIRA e dissolvia a ordem que `byUrgency` tinha acabado de produzir. Nenhum jogo além do
   * duelo priorizava vencido coisa nenhuma; era sorteio uniforme sobre o baralho.
   *
   * Agora o embaralhamento é DENTRO de cada grupo: os vencidos continuam na frente (é o que a
   * revisão espaçada pede), mas em ordem variada entre rodadas — sem isso, os mesmos vencidos
   * caíam sempre na mesma sequência e a partida virava repetição. Medido antes do conserto: o
   * Termo entregava as MESMAS 7 palavras em 5 rodadas seguidas, num baralho de 200.
   */
  const evitar = opts.evitar;
  let ordenados: VocabCard[];
  if (opts.memoria && opts.semente) {
    /* SELEÇÃO v2: a régua de memória decide as camadas; a semente por jogo decide a ordem dentro
       delas. O duelo mantém os vencidos por urgência (é a mecânica dele): a régua só reordena o
       resto. */
    const urgentesSet = new Set(vencidos);
    const { ordenados: porMemoria } = ordenarPorMemoria(noBaralho, (c) => c.word, {
      memoria: opts.memoria,
      semente: `${gameId}:${opts.semente}`,
      agora: now,
      diaDe: opts.diaDe ?? ((ts) => Math.floor(ts / 86_400_000)),
      urgente: (c) => urgentesSet.has(c),
      cotaDeNovas: 0.3,
      limite: limite,
    });
    ordenados =
      gameId === 'blitz'
        ? [...vencidos.filter((c) => porMemoria.includes(c)), ...porMemoria.filter((c) => !urgentesSet.has(c))]
        : porMemoria;
    if (evitar?.size) {
      const semEvitadas = ordenados.filter((c) => !evitar.has(c.word));
      // Exclusão de verdade quando sobra material; senão, demoção (nunca uma rodada vazia).
      ordenados =
        opts.excluirEvitadas && semEvitadas.length >= def.minItems
          ? semEvitadas
          : [...semEvitadas, ...ordenados.filter((c) => evitar.has(c.word))];
    }
  } else {
    const base =
      gameId === 'blitz'
        ? // O duelo é a revisão cronometrada: do mais atrasado ao menos, sem embaralhar os vencidos —
          // aqui a ordem de urgência É a mecânica. Completa com o resto quando faltam vencidos.
          [...vencidos, ...shuffle(resto)]
        : [...shuffle(vencidos), ...shuffle(resto)];

    // Estável: `filter` preserva a ordem acima dentro de cada metade.
    ordenados = !evitar?.size
      ? base
      : [...base.filter((c) => !evitar.has(c.word)), ...base.filter((c) => evitar.has(c.word))];
  }

  const itens: MinigameItem[] = [];
  /**
   * A PISTA TEM DE IDENTIFICAR A RESPOSTA — a invariante que faltava, e que nenhum cartão isolado
   * pode garantir.
   *
   * `avaliarCartao` valida a FORMA de um cartão, um por um. Ela nunca poderia perceber que dois
   * cartões diferentes têm a MESMA pista: `body → morto` e `dead → morto` são ambos bem-formados,
   * e juntos na mesma rodada produzem um enigma sem resposta — a pessoa lê "morto", escreve
   * "dead", e o jogo diz que errou.
   *
   * Não é caso raro. Medido no léxico embutido: 490 traduções servem a mais de uma palavra
   * inglesa, afetando 1.116 das 3.997 (28%). "conta" é pista de sete palavras diferentes
   * (check, account, bill, calculation, responsibility, responsible, invoice). O baralho
   * capturado tem o mesmo problema, por outro caminho.
   *
   * Recusar um item NÃO interrompe a rodada: o laço continua descendo a lista. Uma rodada com
   * menos itens é jogável; uma rodada com pista ambígua, não.
   */
  const pistasUsadas = new Set<string>();
  /* A MESMA PALAVRA DUAS VEZES NA RODADA é o espelho do defeito acima: dois cartões de "bank" (uma
     tradução cada) punham duas cartas "bank" idênticas na Memória, e só uma casava com cada verso.
     A chave é a mesma régua de acento/caixa das pistas. */
  const respostasUsadas = new Set<string>();
  /* As palavras do acervo por PISTA — para o item saber quais outras respostas a mesma tradução
     aceita ("quarto" → room, bedroom). Medido no léxico embutido: 28% das palavras dividem pista. */
  /* Montado só quando o primeiro item precisa dele: rodada sem item nenhum não paga a varredura. */
  let porPista: Map<string, string[]> | null = null;
  const palavrasDaPista = (chave: string): string[] => {
    if (!porPista) {
      porPista = new Map<string, string[]>();
      for (const c of noBaralho) {
        const k = chaveComparavel(c.translation ?? '');
        if (!k) continue;
        const lista = porPista.get(k);
        if (lista) lista.push(c.word.trim());
        else porPista.set(k, [c.word.trim()]);
      }
    }
    return porPista.get(chave) ?? [];
  };
  for (const card of ordenados) {
    if (itens.length >= limite) break;
    // Memória: o par É palavra↔tradução, então frase-com-lacuna não serve de carta.
    if (def.requiresTranslation && !(card.translation ?? '').trim()) continue;
    const pista = promptFor(card);
    if (!pista) continue;
    /* Caça-PALAVRAS não usa frase como pista. A lacuna vem de fala real e chega a 150 caracteres
       numa coluna estreita: vira parede de texto para um jogo cuja tarefa é achar uma palavra na
       grade. Sem tradução curta, o cartão sai da rodada em vez de virar atrito. */
    if (pista.clozed && gameId === 'wordsearch') continue;
    /* Na MEMÓRIA o par é palavra ↔ tradução (o comentário acima): a tradução que a régua reprovou
       caía na frase com lacuna, e a mesa ganhava um par no MESMO idioma ("أنا" com "_____ آسف لكن ذلك
       مستحيل."), uma carta de frase inteira que não é o que o jogo pede. Sem tradução que sirva, o
       cartão fica fora desta mesa. */
    if (pista.clozed && gameId === 'memory') continue;
    /* Charada joga sobre a FRASE do proprio usuario: item sem frase nao produz enigma, e um item
       que o jogo descarta nao pode ser contado pelo gate. */
    /* E a frase precisa ABRIR LACUNA: o tabuleiro monta o enigma com `makeCloze`, e a frase em que a
       palavra não aparece como palavra (flexionada, ou colada a outra em chinês) não dá enigma. O
       gate contava essas, e o jogo voltava para a grade ao ser aberto. */
    if (gameId === 'vitendawili' && !pista.clozed && !temLacuna(card.sentence ?? '', card.word ?? '')) continue;
    const chaveDaPista = chaveComparavel(pista.prompt);
    if (chaveDaPista && pistasUsadas.has(chaveDaPista)) continue;
    const chaveDaResposta = chaveComparavel(card.word);
    if (chaveDaResposta && respostasUsadas.has(chaveDaResposta)) continue;
    pistasUsadas.add(chaveDaPista);
    respostasUsadas.add(chaveDaResposta);
    const mesmasPista =
      !comAlternativas || pista.clozed ? [] : palavrasDaPista(chaveComparavel(card.translation ?? ''));
    const alternativas = [...new Set(mesmasPista.filter((w) => chaveComparavel(w) !== chaveDaResposta))];
    itens.push({
      cardId: card.id,
      prompt: pista.prompt,
      answer: card.word.trim(),
      sentence: card.sentence,
      // O idioma do CARTÃO pela função única (`idiomaDoCartao`): vazio quando não há, nunca um chute.
      lang: idiomaDoCartao(card),
      clozed: pista.clozed,
      ...(alternativas.length ? { alternativas } : {}),
    });
  }
  /* CORRENTE E RESTRICAO DE CONJUNTO, nao de item: nao adianta filtrar um a um. O gate contava
     todos os itens elegiveis e o jogo depois nao achava corrente nenhuma, entao a carta prometia
     material e voltava para a grade ao ser clicada. Aqui a rodada JA nasce sendo a corrente. */
  if (gameId === 'shiritori') return itensDaCorrente(itens);
  return itens;
}

/** Há itens suficientes para este jogo? A tela usa isto para habilitar (ou explicar o que falta). */
export function canPlay(
  gameId: MinigameId,
  cards: VocabCard[],
  opts: BuildItemsOptions = {},
): { ok: boolean; disponiveis: number; faltam: number } {
  const def = MINIGAMES[gameId];
  /* O limite fica com o builder quando ele tem regra propria de pool (shiritori procura a
     corrente num pool maior); forcar `maxItems` aqui fazia o gate perguntar outra coisa. */
  const disponiveis = itensDe(
    gameId,
    cards,
    { ...opts, ...(gameId === 'shiritori' ? {} : { limit: def.maxItems }) },
    false,
  ).length;
  return { ok: disponiveis >= def.minItems, disponiveis, faltam: Math.max(0, def.minItems - disponiveis) };
}

/**
 * Pista ENCURTADA, para espaços estreitos (a lista lateral do caça-palavras).
 *
 * Necessário porque a pista de reserva é a frase real com lacuna, e fala capturada não tem
 * tamanho: apareceram pistas de 150 caracteres numa coluna de 16rem — ilegíveis e quebrando o
 * layout. Aqui a frase é recortada numa JANELA em torno da lacuna, que é a única parte que
 * ajuda a lembrar; reticências avisam que há mais texto (não fingimos que a frase acabou).
 */
export function shortPrompt(prompt: string, max = 64): string {
  const texto = prompt.trim();
  if (texto.length <= max) return texto;
  const lacuna = texto.indexOf('___');
  if (lacuna < 0) return texto.slice(0, max - 1).trimEnd() + '…';
  // Centraliza a janela na lacuna, sem estourar as bordas da frase.
  const metade = Math.floor((max - 3) / 2);
  const ini = Math.max(0, lacuna - metade);
  const fim = Math.min(texto.length, ini + max);
  return (ini > 0 ? '…' : '') + texto.slice(ini, fim).trim() + (fim < texto.length ? '…' : '');
}

/**
 * Alternativas erradas para uma pergunta de múltipla escolha (o duelo). Vêm de OUTRAS palavras
 * reais do baralho — distrator inventado é pista de que a resposta certa é a "estranha".
 * A resposta correta nunca entra na lista.
 */
export function distractorsFor(
  item: MinigameItem,
  itens: MinigameItem[],
  quantidade = 3,
  shuffle = embaralhar,
): string[] {
  const alvo = item.answer.toLowerCase();
  /* MESMO IDIOMA, sempre. Sem isto a alternativa em outro alfabeto denuncia a certa por
     eliminacao — e o pool CHEGA misto: com `fonte.lang` vazio (o estado inicial de `Play`), o
     filtro de idioma do servidor e pulado (`quality.ts:338`). Preferir menos alternativas a
     alternativas de outra lingua: a rodada curta e honesta, a rodada com pista nao. */
  const doAlvo = baseLang(item.lang);
  const mesmoIdioma = (i: MinigameItem) => !doAlvo || !i.lang || baseLang(i.lang) === doAlvo;
  /* Uma alternativa por PALAVRA, não por grafia: "Bank" (importado) e "bank" (capturado) eram duas
     cartas iguais na mesa, e uma delas "errada" (QA dos jogos, 2026-09-26). */
  const vistas = new Set([alvo]);
  const candidatos: string[] = [];
  for (const i of itens) {
    const k = i.answer.toLowerCase();
    if (vistas.has(k) || !mesmoIdioma(i)) continue;
    vistas.add(k);
    candidatos.push(i.answer);
  }
  return shuffle(candidatos).slice(0, quantidade);
}
