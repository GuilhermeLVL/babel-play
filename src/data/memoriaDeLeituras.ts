/**
 * A MEMÓRIA CURTA DAS LEITURAS: voltar a uma tela não espera a rede de novo.
 *
 * Cada tela lê os seus dados ao montar, e ir e voltar no menu repetia tudo: medido em produção em 28/12/2026, abrir o Jogar
 * fazia 12 pedidos e levava 0,9 s, toda vez, com os mesmos dados de um minuto antes. Aqui a mesma leitura, feita de novo em
 * até `VALE_MS`, responde na hora.
 *
 * O QUE GARANTE QUE NADA FICA VELHO:
 *  - só as leituras de `LEMBRADAS` entram (nada de plano, cobrança, idade, cota ou sorteio de rodada);
 *  - qualquer escrita da pessoa, no começo e no fim dela, invalida tudo;
 *  - voltar à aba também: a pessoa pode ter estudado em outro aparelho;
 *  - trocar de conta apaga até os corpos guardados.
 *
 * Vencida, a leitura vai ao servidor; a conferência por ETag é do próprio navegador (as rotas não mandam `no-store`).
 * Só em memória, e só com conta (ou no self-host). Desligada até `ligarMemoriaDeLeituras()`, que o `main.tsx` chama: os testes que
 * importam a camada de dados direto continuam vendo cada chamada sair.
 */
import { edicaoEstatica } from '../lib/edicaoEstatica';
import { aoMudarDono, aoMudarIdentidade, estadoDeIdentidade } from '../lib/identidade';
import { estadoDaProtecao } from '../lib/protecaoDoMenor';

export const VALE_MS = 90_000;
const TETO = 40;

const LEMBRADAS = [
  /^\/api\/settings$/,
  /^\/api\/sessions(\/[^/]+)?$/,
  /^\/api\/vocab$/,
  /^\/api\/vocab\/(conteudo|resumo|opcoes-da-revisao|marcadas|vistas)$/,
  /^\/api\/anki\/decks$/,
  /^\/api\/exercises\/(historico|results|recordes)$/,
];

/** Escritas que não mudam nada do que está em `LEMBRADAS`: a medição do app e a IA, que só devolve texto. */
const SEM_EFEITO = [
  /^\/api\/ai\//,
  /^\/api\/tutor\//,
  /^\/api\/anuncios\//,
  /^\/api\/metricas\//,
  /^\/api\/erros-do-cliente$/,
  /^\/api\/me\/medicao-do-dia$/,
  /* A carteira de Seeds e a presença do dia não estão em `LEMBRADAS`; saem em todo arranque e jogavam fora o que a tela já tinha
     pedido. */
  /^\/api\/metrics\/(seeds\/|presenca$)/,
];

interface Corpo {
  texto: string;
  status: number;
  cabecalhos: [string, string][];
}
interface Leitura {
  em: number;
  geracao: number;
  resposta: Promise<Corpo>;
}

let ligada = false;
let geracao = 0;
const leituras = new Map<string, Leitura>();
/** Os endereços completos já pedidos de cada rota, para adiantar os mesmos (`adiantarLeituras`). */
const enderecos = new Map<string, Set<string>>();

const rotaDe = (url: string) => url.split('?')[0];

function esquecerTudo(): void {
  geracao++;
  leituras.clear();
  enderecos.clear();
}

export function ligarMemoriaDeLeituras(): () => void {
  if (edicaoEstatica()) return () => undefined;
  ligada = true;
  const aoVoltar = () => {
    if (document.visibilityState === 'visible') geracao++;
  };
  document.addEventListener('visibilitychange', aoVoltar);
  const largar = [aoMudarIdentidade(esquecerTudo), aoMudarDono(esquecerTudo)];
  return () => {
    ligada = false;
    document.removeEventListener('visibilitychange', aoVoltar);
    for (const f of largar) f();
    esquecerTudo();
  };
}

/** Uma escrita começou ou terminou. */
export function avisarEscrita(url: string): void {
  if (!SEM_EFEITO.some((r) => r.test(rotaDe(url)))) geracao++;
}

const podeLembrar = (url: string) =>
  ligada &&
  LEMBRADAS.some((r) => r.test(rotaDe(url))) &&
  /* Sem conta, e na conta que espera o responsável, quem responde é o servidor em memória: já é na hora. */
  (estadoDeIdentidade() === 'conta' || estadoDeIdentidade() === 'selfhost') &&
  !estadoDaProtecao()?.restrita;

async function guardar(res: Response): Promise<Corpo> {
  return {
    texto: await res.text(),
    status: res.status,
    cabecalhos: [...res.headers.entries()].filter(([k]) => k !== 'content-encoding' && k !== 'content-length'),
  };
}

const semCorpo = (status: number) => status === 204 || status === 205 || status === 304;
const devolver = (c: Corpo) =>
  new Response(semCorpo(c.status) ? null : c.texto, { status: c.status, headers: c.cabecalhos });

function cancelavel<T>(promessa: Promise<T>, sinal?: AbortSignal | null): Promise<T> {
  if (!sinal) return promessa;
  if (sinal.aborted) return Promise.reject(sinal.reason);
  return new Promise((ok, erro) => {
    sinal.addEventListener('abort', () => erro(sinal.reason), { once: true });
    promessa.then(ok, erro);
  });
}

/**
 * A leitura lembrada, ou `null` quando este pedido não é daqui (quem chama segue para a rede). `buscar` faz o pedido de verdade.
 */
export function lerLembrando(
  url: string,
  init: RequestInit,
  buscar: () => Promise<Response>,
): Promise<Response> | null {
  /* `no-cache` é de quem lê para gravar por cima: precisa do que está no servidor agora. */
  if ((init.method ?? 'GET').toUpperCase() !== 'GET' || init.cache === 'no-cache' || !podeLembrar(url)) return null;
  const antes = leituras.get(url);
  if (!antes || antes.geracao !== geracao || Date.now() - antes.em > VALE_MS) {
    const nova: Leitura = {
      em: Date.now(),
      geracao,
      resposta: buscar().then(guardar),
    };
    leituras.delete(url);
    leituras.set(url, nova);
    if (leituras.size > TETO) leituras.delete(leituras.keys().next().value!);
    const conhecidos = enderecos.get(rotaDe(url)) ?? new Set<string>();
    conhecidos.delete(url);
    conhecidos.add(url);
    if (conhecidos.size > 3) conhecidos.delete(conhecidos.values().next().value!);
    enderecos.set(rotaDe(url), conhecidos);
    /* Só a resposta boa é lembrada: a falha sai da memória, e a próxima chamada tenta de novo. */
    const esquecer = () => {
      if (leituras.get(url) === nova) leituras.delete(url);
    };
    nova.resposta.then((c) => (c.status === 200 ? undefined : esquecer()), esquecer);
  }
  return cancelavel(leituras.get(url)!.resposta.then(devolver), init.signal);
}

/* O QUE CADA TELA DO MENU LÊ AO MONTAR. Com parâmetro na URL, só depois da primeira visita (os endereços conhecidos). */
const DA_TELA: Record<string, readonly string[]> = {
  library: ['/api/sessions', '/api/settings', '/api/vocab/conteudo'],
  play: [
    '/api/vocab',
    '/api/sessions',
    '/api/settings',
    '/api/anki/decks',
    '/api/vocab/conteudo',
    '/api/exercises/historico',
    '/api/exercises/results',
    '/api/exercises/recordes',
  ],
  estatisticas: ['/api/vocab', '/api/exercises/results'],
  /* Sem `/api/vocab`: a aba Hoje vive do resumo, e o baralho inteiro só desce em Palavras. */
  cartoes: ['/api/settings', '/api/vocab/opcoes-da-revisao', '/api/vocab/resumo', '/api/vocab/conteudo'],
};
const SEM_PARAMETRO = new Set([
  '/api/sessions',
  '/api/settings',
  '/api/vocab',
  '/api/anki/decks',
  '/api/vocab/opcoes-da-revisao',
]);

/** Os endereços que a tela vai pedir, para o ponteiro sobre o menu já sair na frente (`adiantarDados`). */
export function leiturasDaTela(tela: string): string[] {
  if (!ligada) return [];
  return (DA_TELA[tela] ?? []).flatMap((rota) => {
    const conhecidos = [...(enderecos.get(rota) ?? [])];
    return conhecidos.length ? conhecidos : SEM_PARAMETRO.has(rota) ? [rota] : [];
  });
}
