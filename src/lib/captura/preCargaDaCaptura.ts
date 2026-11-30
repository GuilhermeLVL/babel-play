import urlDoWorkerDeStt from '../../gateway/adapters/whisperWorker.ts?worker&url';
import { baseDoWasm } from '../../gateway/baseDoWasm';
import urlDoWorkerDoVad from '../../gateway/capture/vadWorker.ts?worker&url';

/**
 * PRÉ-CARGA DOS CHUNKS DA CAPTURA (openspec `modelos-confiaveis-e-offline` 4.1, fase 1 do offline): quando a tela de Legendar abre
 * com internet, baixa em segundo plano o que "Iniciar" vai pedir e que o navegador só pede no clique: os chunks dos workers de
 * STT e do detector de fala (VAD), o modelo do VAD e o runtime do ONNX (`ort-wasm-*`). Com o service worker registrado, cada
 * resposta fica guardada (`RUNTIME` em `scripts/vite/serviceWorker.ts`), e o "Iniciar" sem rede passa a achar tudo. Sem o service
 * worker, ainda aquece o cache HTTP. Os pesos dos modelos NÃO entram aqui (têm o cache validado, `cacheDePesos.ts`).
 *
 * SÓ QUANDO BARATO: nada com a economia de dados do navegador ligada, sem rede, ou em conexão que não seja 4g. Uma vez por
 * página; falha de rede é silenciosa (é uma otimização, nunca um passo da captura).
 */

interface ConexaoDoNavegador {
  saveData?: boolean;
  effectiveType?: string;
}

/** As URLs a aquecer, na ordem em que a captura as pede. Pura. */
export function urlsDaPreCarga(baseDoOrt: string = baseDoWasm()): string[] {
  const ort = (nome: string) => `${baseDoOrt}${nome}`;
  return [
    urlDoWorkerDeStt,
    urlDoWorkerDoVad,
    '/silero_vad_legacy.onnx',
    ort('ort-wasm-simd-threaded.jsep.mjs'),
    ort('ort-wasm-simd-threaded.jsep.wasm'),
  ];
}

/** A pré-carga vale a pena agora? Pura: o ambiente entra por parâmetro. */
export function podePreCarregar(a: { online: boolean; conexao?: ConexaoDoNavegador | null }): boolean {
  if (!a.online) return false;
  const c = a.conexao;
  if (!c) return true;
  if (c.saveData) return false;
  return c.effectiveType === undefined || c.effectiveType === '4g';
}

let feita = false;

/** Dispara a pré-carga (uma vez por página). Devolve as URLs pedidas, ou `[]` quando não fez nada. */
export async function preCarregarACaptura(
  a: {
    online?: boolean;
    conexao?: ConexaoDoNavegador | null;
    buscar?: (url: string) => Promise<unknown>;
    urls?: string[];
  } = {},
): Promise<string[]> {
  if (feita) return [];
  const online = a.online ?? (typeof navigator === 'undefined' || navigator.onLine !== false);
  const conexao =
    a.conexao !== undefined
      ? a.conexao
      : typeof navigator === 'undefined'
        ? null
        : ((navigator as Navigator & { connection?: ConexaoDoNavegador }).connection ?? null);
  if (!podePreCarregar({ online, conexao })) return [];
  feita = true;
  const buscar =
    a.buscar ?? ((url: string) => fetch(url, { priority: 'low' } as RequestInit).then((r) => r.arrayBuffer()));
  const urls = a.urls ?? urlsDaPreCarga();
  const pedidas: string[] = [];
  // Um de cada vez: é segundo plano, e não pode disputar a banda com o que a tela está carregando.
  for (const url of urls) {
    try {
      await buscar(url);
      pedidas.push(url);
    } catch {
      /* otimização: um arquivo que falha não impede os outros nem a captura */
    }
  }
  return pedidas;
}

/** SÓ PARA TESTE: volta ao estado de página nova. */
export function reiniciarPreCargaParaTeste(): void {
  feita = false;
}
