import '../../../styles/jogosNovos.css';

import React, { type ReactNode, useEffect, useRef, useState } from 'react';

import { t } from '../../../lib/i18n';
import type { NomeDoDesenho } from '../../../lib/sinal/desenhos';
import DesenhoSinal from '../../sinal/DesenhoSinal';
import { VitrineSinal } from './pecas';

interface JogoNovo {
  /** O nome dele dentro de `public/jogos-tinta/jogos.js`. */
  id: string;
  nome: string;
  faz: string;
  desenho: NomeDoDesenho;
}
/** Os treze jogos em bolinhas (`public/jogos-tinta/`): por ora só em inglês, com palavras próprias ou as que a pessoa escrever neles. */
const JOGOS_NOVOS: readonly JogoNovo[] = [
  { id: 'areia', nome: 'Debaixo da areia', faz: 'Cave e ache a palavra pedida.', desenho: 'palavra:324' },
  { id: 'vagalume', nome: 'Vaga-lumes', faz: 'Passe pelas letras na ordem.', desenho: 'palavra:18' },
  { id: 'estrela', nome: 'Constelação', faz: 'Ligue as palavras da frase.', desenho: 'palavra:304' },
  { id: 'disco', nome: 'Sílaba forte', faz: 'Toque onde a voz pesa.', desenho: 'palavra:481' },
  { id: 'corrida', nome: 'Corrida no disco', faz: 'Voe na sílaba mais forte.', desenho: 'palavra:664' },
  { id: 'radio', nome: 'Sintonize', faz: 'Gire até o chiado virar desenho.', desenho: 'palavra:899' },
  { id: 'barraca', nome: 'Estilingue', faz: 'Acerte o contrário do desenho.', desenho: 'palavra:759' },
  { id: 'lago', nome: 'Pescaria', faz: 'Pesque só o que é do grupo.', desenho: 'palavra:340' },
  { id: 'neve', nome: 'Bola de neve', faz: 'Junte o que pede an ou a.', desenho: 'palavra:763' },
  { id: 'metro', nome: 'Próxima estação', faz: 'Monte a frase vagão a vagão.', desenho: 'palavra:0' },
  { id: 'doce', nome: 'Doceria', faz: 'Faça o pedido em inglês.', desenho: 'palavra:1045' },
  { id: 'erro', nome: 'Ache o erro', faz: 'Ilumine a palavra errada.', desenho: 'palavra:586' },
  { id: 'numero', nome: 'Que número foi?', faz: 'Ouça e gire até o número.', desenho: 'palavra:417' },
];

/** O jogo aberto, por cima do app inteiro. Ele vive numa página do próprio site; "Jogos" e Esc devolvem a pessoa. */
function JogoAberto({ jogo, aoSair }: { jogo: JogoNovo; aoSair: () => void }) {
  const caixa = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    caixa.current?.showModal();
    const ouvir = (e: MessageEvent) => {
      if (e.origin === location.origin && (e.data as { frasyJogos?: string } | null)?.frasyJogos === 'sair') aoSair();
    };
    addEventListener('message', ouvir);
    return () => removeEventListener('message', ouvir);
  }, [aoSair]);
  return (
    <dialog ref={caixa} className="jn-aberto" aria-label={t(jogo.nome)} onClose={aoSair}>
      <iframe
        title={t(jogo.nome)}
        src={`${import.meta.env.BASE_URL}jogos-tinta/index.html#${jogo.id}`}
        allow="autoplay"
      />
    </dialog>
  );
}

/** A prateleira dos jogos novos, no mesmo desenho da de sempre. `children`: os filtros da tela. */
export default function JogosNovos({ children }: { children: ReactNode }) {
  const [vista, setVista] = useState(JOGOS_NOVOS[0]);
  const [aberto, setAberto] = useState<JogoNovo | null>(null);
  const [sair] = useState(() => () => setAberto(null));
  return (
    <>
      <VitrineSinal
        rotulo={t('Jogo em vista')}
        cena={{ tipo: 'desenho', nome: vista.desenho }}
        quem={vista.id}
        sobre={
          <>
            <h2>{t(vista.nome)}</h2>
            <p className="st-hj">{t(vista.faz)}</p>
            <p className="st-sm">{t('Só em inglês, por enquanto.')}</p>
            <div className="st-ac">
              <button type="button" className="st-b" data-testid="jogar-novo" onClick={() => setAberto(vista)}>
                {t('Jogar')}
              </button>
            </div>
          </>
        }
      >
        {children}
        <ul className="st-hl st-grade jn-grade">
          {JOGOS_NOVOS.map((j) => (
            <li key={j.id}>
              <button
                type="button"
                data-jogo-novo={j.id}
                aria-pressed={vista.id === j.id}
                onClick={() => (vista.id === j.id ? setAberto(j) : setVista(j))}
              >
                <DesenhoSinal nome={j.desenho} />
                <b>{t(j.nome)}</b>
                <small>{t(j.faz)}</small>
              </button>
            </li>
          ))}
        </ul>
      </VitrineSinal>
      {aberto && <JogoAberto jogo={aberto} aoSair={sair} />}
    </>
  );
}
