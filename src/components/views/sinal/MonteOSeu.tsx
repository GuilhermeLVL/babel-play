import '../../../styles/movimentoJogos.css';
import '../../../styles/monteOSeu.css';

import React, { useState } from 'react';

import {
  jeitoDe,
  type OpcaoDe,
  OPCOES_DO_JEITO,
  type PecaDoJeito,
  PECAS_DO_JEITO,
} from '../../../core/sinal/jeitoDoTema';
import { t, tp } from '../../../lib/i18n';
import { movimentoReduzido } from '../../../lib/movimento/reduzido';
import { escolherPeca, mudarGosto, useGosto, voltarAoJeitoDoTema } from '../../../lib/sinal/gosto';
import { Filtros } from './pecas';
import PreviaDoJeito, { temPrevia } from './PreviaDoJeito';

/** O nome de cada peça e de cada opção, com o que ela faz quando o nome não basta. */
const NOMES: {
  [P in PecaDoJeito]: { nome: string; opcoes: Record<OpcaoDe<P>, readonly [nome: string, faz?: string]> };
} = {
  transformacao: {
    nome: 'Transformação',
    opcoes: {
      fluxo: ['Fluxo', 'Cada grão vai direto ao novo lugar.'],
      redemoinho: ['Redemoinho', 'Gira uma volta para dentro e abre no desenho novo.'],
      desmorona: ['Desmorona', 'Cai como areia e sobe montando o próximo.'],
      varredura: ['Varredura', 'Uma linha de cor passa e troca o desenho.'],
      explosao: ['Explosão', 'Espalha de uma vez e volta devagar.'],
      onda: ['Onda de som', 'Vira uma onda, e a onda vira o próximo desenho.'],
      dobra: ['Dobra', 'Fecha ao meio como papel e abre já no desenho novo.'],
      chuva: ['Chuva', 'Escorre para baixo e o próximo cai do alto.'],
      pincelada: ['Pincelada', 'Cada grão segue o traço do pincel até o novo lugar.'],
    },
  },
  grao: {
    nome: 'Grão',
    opcoes: {
      ponto: ['Ponto'],
      traco: ['Traço'],
      pixel: ['Pixel'],
      letra: ['Letras'],
      bolha: ['Bolha'],
      tinta: ['Tinta'],
      folha: ['Folha'],
      estrela: ['Estrela'],
      risco: ['Risco'],
      hachura: ['Hachura'],
      listra: ['Listra'],
      lasca: ['Lasca'],
      migalha: ['Migalha de giz'],
      floco: ['Floco'],
      areia: ['Areia'],
      sulco: ['Sulco'],
      luz: ['Luz que pisca'],
      dobra: ['Papel dobrado'],
      quadro: ['Quadro de filme'],
    },
  },
  tela: {
    nome: 'Troca de tela',
    opcoes: {
      sobe: ['Passo curto', 'A tela nova chega com um passo curto.'],
      lado: ['Desliza', 'A tela nova vem do lado para onde você foi.'],
      abre: ['Abre', 'O que você tocou cresce até virar a tela.'],
      circulo: ['Círculo', 'Um círculo cresce de onde você tocou.'],
      faixa: ['Faixa', 'Uma faixa de cor passa e deixa a tela nova atrás.'],
    },
  },
  marca: {
    nome: 'Marca do menu',
    opcoes: { desliza: ['Desliza'], elastica: ['Estica'], salta: ['Salta'], onda: ['Onda'] },
  },
  resposta: {
    nome: 'Acerto e erro',
    opcoes: {
      respingo: ['Respingo', 'Gotas saem do pé da palavra. No erro, ela balança.'],
      anel: ['Anel', 'Um anel abre em volta e o sinal se desenha.'],
      tinta: ['Tinta', 'A cor preenche a palavra. No erro, avança e recua.'],
      carimbo: ['Carimbo', 'A palavra bate no papel. No erro, ela pende e volta.'],
    },
  },
  carta: {
    nome: 'Carta da revisão',
    opcoes: {
      direcao: ['Para o lado', 'Sai para o lado da nota que você deu.'],
      guarda: ['Volta à pilha', 'Sobe, passa por trás e entra no fim da pilha.'],
      ladrilho: ['Vira pó', 'Quebra em pedacinhos que sobem e somem.'],
      conta: ['Entra na conta', 'Encolhe até o número de cartas que faltam.'],
    },
  },
  narracao: {
    nome: 'Narração',
    opcoes: {
      desenrola: ['Marca-texto', 'A marca se desenrola pela frase inteira.'],
      palavra: ['Palavra por palavra', 'A palavra falada fica marcada.'],
      bolinha: ['Bolinha', 'Uma bolinha salta de palavra em palavra.'],
      foco: ['Foco', 'O resto da página recua.'],
      risco: ['Sublinhado', 'Um risco fino corre por baixo das palavras.'],
    },
  },
  pagina: {
    nome: 'Página do livro',
    opcoes: {
      desliza: ['Desliza', 'A página nova empurra a de antes.'],
      folha: ['Folha de papel', 'A folha gira pela lombada, com sombra.'],
      pilha: ['Pilha', 'A folha sai por cima, um pouco torta.'],
      linhas: ['Linha a linha', 'As linhas chegam uma depois da outra.'],
    },
  },
};

/**
 * MONTE O SEU (openspec `movimento-por-tema`): o jeito de se mexer do tema em oito peças, e a pessoa troca só as que quiser. Uma
 * linha por peça, com a opção que vale; só uma aberta por vez, com a prévia dela ali mesmo. As partículas têm a prévia no palco
 * ao lado (`aoMostrar`). O que ela não trocou continua seguindo o tema, também quando troca de tema.
 */
export default function MonteOSeu({
  tema,
  nomeDoTema,
  aoMostrar,
}: {
  tema: string;
  nomeDoTema: string;
  /** Mudou uma peça das partículas: o palco mostra outra coisa, para a pessoa ver a viagem. */
  aoMostrar: () => void;
}) {
  const g = useGosto();
  const [aberta, setAberta] = useState<PecaDoJeito | null>('transformacao');
  const jeito = jeitoDe(tema, g.pecas);
  const suas = Object.keys(g.pecas).length;
  const mexeu = suas > 0 || g.fluidez !== 1 || g.tamanho !== 1;
  const escolher = (peca: PecaDoJeito, valor: string) => {
    escolherPeca(tema, peca, valor as never);
    if (!temPrevia(peca)) aoMostrar();
  };
  return (
    <>
      <div className="st-monte-topo">
        <p className="st-sm" role="status">
          {suas
            ? tp(suas, '{n} peça é sua; as outras seguem o tema.', '{n} peças são suas; as outras seguem o tema.')
            : t('Tudo no jeito do tema {tema}. Troque só o que quiser.', { tema: nomeDoTema })}
        </p>
        <button type="button" className="st-lk" disabled={!mexeu} onClick={voltarAoJeitoDoTema}>
          {t('Voltar ao do tema')}
        </button>
      </div>
      {movimentoReduzido() && (
        <p className="st-sm">
          {t('As animações estão desligadas: a sua escolha fica guardada para quando você ligar.')}
        </p>
      )}
      <ul className="st-lista st-monte">
        {PECAS_DO_JEITO.map((peca) => {
          const valor = jeito[peca];
          const { nome, opcoes } = NOMES[peca];
          const nomeDe = (o: string) => (opcoes as Record<string, readonly [string, string?]>)[o];
          const [atual, faz] = nomeDe(valor);
          return (
            <li key={peca}>
              <button
                type="button"
                data-peca={peca}
                aria-expanded={aberta === peca}
                aria-controls={`peca-${peca}`}
                onClick={() => setAberta(aberta === peca ? null : peca)}
              >
                {t(nome)}
                <span data-sua={peca in g.pecas || undefined}>{t(atual)}</span>
              </button>
              {aberta === peca && (
                <div className="st-mais" id={`peca-${peca}`}>
                  {temPrevia(peca) && <PreviaDoJeito peca={peca} valor={valor} />}
                  <Filtros<string>
                    classe="livre"
                    rotulo={t(nome)}
                    valor={valor}
                    opcoes={OPCOES_DO_JEITO[peca].map((o) => ({ id: o, rotulo: t(nomeDe(o)[0]) }))}
                    aoTrocar={(o) => escolher(peca, o)}
                  />
                  {faz && <p className="st-sm">{t(faz)}</p>}
                  {peca === 'grao' && <Reguas />}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

function Reguas() {
  const g = useGosto();
  return (
    <>
      <label className="st-regua">
        {t('Fluidez')}
        <input
          type="range"
          min="0.2"
          max="2.4"
          step="0.1"
          value={g.fluidez}
          onChange={(e) => mudarGosto({ fluidez: Number(e.target.value) })}
        />
      </label>
      <label className="st-regua">
        {t('Tamanho do grão')}
        <input
          type="range"
          min="0.7"
          max="1.8"
          step="0.1"
          value={g.tamanho}
          onChange={(e) => mudarGosto({ tamanho: Number(e.target.value) })}
        />
      </label>
    </>
  );
}
