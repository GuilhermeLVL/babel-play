/**
 * PORTA DE ENTRADA da leitura de um baralho no navegador. Texto (`.txt/.csv/.tsv`) é lido aqui mesmo,
 * na thread principal (é barato); `.apkg` vai para um Web Worker (`leitorDeApkg.worker.ts`), que é
 * encerrado ao terminar ou falhar — o WASM do SQLite e a coleção aberta não ficam ocupando memória.
 */
import { type LeituraAnki, lerTextoAnki } from '../../core/anki';
import type { MensagemDoLeitor, MensagemParaOLeitor } from './leitorDeApkg.worker';
import type { MapeamentoDaLeitura, ProgressoDaLeitura } from './lerApkg';

const EH_TEXTO = /\.(txt|csv|tsv)$/i;

/**
 * PRAZO DA LEITURA (SEC-F2-6): a leitura no worker é síncrona e não tem como se interromper; um arquivo hostil que
 * passasse pelas travas de `lerApkg` prenderia o worker (e a importação) para sempre. Passado o prazo, o worker é
 * encerrado daqui. Folgado para um baralho real perto do teto de 300 MB num celular lento.
 */
export const PRAZO_DA_LEITURA_MS = 3 * 60_000;

export async function lerBaralhoNoNavegador(
  arquivo: File,
  aoProgredir?: (p: ProgressoDaLeitura) => void,
  /** Liga o Mapeador (confiança por tipo de nota); `.txt/.csv` não tem tipo de nota e ignora. */
  mapeamento?: MapeamentoDaLeitura,
): Promise<LeituraAnki> {
  if (EH_TEXTO.test(arquivo.name)) return lerTextoAnki(await arquivo.text());

  const worker = new Worker(new URL('./leitorDeApkg.worker.ts', import.meta.url), { type: 'module' });
  let prazo: ReturnType<typeof setTimeout> | undefined;
  try {
    return await new Promise<LeituraAnki>((resolve, reject) => {
      prazo = setTimeout(
        () =>
          reject(
            new Error(
              'a leitura do baralho demorou demais e foi interrompida; confira se o arquivo é um .apkg do Anki',
            ),
          ),
        PRAZO_DA_LEITURA_MS,
      );
      worker.onmessage = (evento: MessageEvent<MensagemDoLeitor>) => {
        const m = evento.data;
        if (m.tipo === 'progresso') aoProgredir?.(m.progresso);
        else if (m.tipo === 'ok') resolve(m.leitura);
        else reject(new Error(m.mensagem));
      };
      // Resposta que não sobreviveu à cópia entre threads (structured clone): sem isto a promessa ficaria pendente.
      worker.onmessageerror = () => reject(new Error('não consegui receber a leitura do baralho'));
      worker.onerror = (evento) => {
        evento.preventDefault();
        reject(new Error(evento.message || 'o leitor de .apkg parou de responder'));
      };
      worker.postMessage({ arquivo, mapeamento } satisfies MensagemParaOLeitor);
    });
  } finally {
    clearTimeout(prazo);
    worker.terminate();
  }
}
