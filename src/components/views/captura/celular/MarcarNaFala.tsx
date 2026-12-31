import { Highlighter, SquarePen } from 'lucide-react';
import { useState } from 'react';

import {
  alternarGrifo,
  type AlvoDaMarca,
  anotar,
  marcaDe,
  TETO_DA_NOTA_DA_FALA,
  useMarcasDaSessao,
} from '../../../../lib/captura/marcasDaSessao';
import { t } from '../../../../lib/i18n';

/**
 * GRIFAR e ANOTAR uma frase ou uma palavra dela, na folha do Ao vivo: os mesmos dados da janela flutuante (`lib/captura/marcasDaSessao.ts`). Os
 * dois botões entram na grade de ações; a nota se escreve embaixo dela (`NotaDaFala`).
 */
export function useMarcar(alvo: AlvoDaMarca | null) {
  const marcas = useMarcasDaSessao();
  const [rascunho, setRascunho] = useState<string | null>(null);
  const marca = alvo ? marcaDe(marcas, alvo) : undefined;
  if (!alvo) return { botoes: null, nota: null };
  const guardar = () => {
    if (rascunho !== null) anotar(alvo, rascunho);
    setRascunho(null);
  };
  return {
    botoes: (
      <>
        <button
          type="button"
          className="folha-acao"
          aria-pressed={!!marca?.grifada}
          onClick={() => alternarGrifo(alvo)}
        >
          <Highlighter aria-hidden /> {marca?.grifada ? t('Grifada') : t('Grifar')}
        </button>
        <button
          type="button"
          className="folha-acao"
          aria-expanded={rascunho !== null}
          onClick={() => (rascunho === null ? setRascunho(marca?.nota ?? '') : guardar())}
        >
          <SquarePen aria-hidden /> {t('Anotar')}
        </button>
      </>
    ),
    nota:
      rascunho !== null ? (
        <form
          className="folha-nota"
          onSubmit={(e) => {
            e.preventDefault();
            guardar();
          }}
        >
          <input
            type="text"
            autoFocus
            maxLength={TETO_DA_NOTA_DA_FALA}
            aria-label={t('Nota')}
            placeholder={
              alvo.palavra
                ? t('O que lembrar de “{palavra}”?', { palavra: alvo.palavra })
                : t('O que lembrar desta frase?')
            }
            value={rascunho}
            onChange={(e) => setRascunho(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Escape') return;
              /* O Esc é da nota: a folha continua aberta. */
              e.preventDefault();
              e.stopPropagation();
              setRascunho(null);
            }}
          />
          <button type="submit" className="folha-acao pri">
            {t('Pronto')}
          </button>
        </form>
      ) : marca?.nota ? (
        <p className="folha-nota-escrita">{marca.nota}</p>
      ) : null,
  };
}
