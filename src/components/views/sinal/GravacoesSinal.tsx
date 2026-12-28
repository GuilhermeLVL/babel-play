import React, { type ComponentProps, useEffect, useState } from 'react';

import { assuntoDoTitulo } from '../../../core/sinal/assuntos';
import { idiomaDaInterface, numero, t, tp } from '../../../lib/i18n';
import { useEntradaDaPagina } from '../../../lib/movimento/useEntradaDaPagina';
import { desenhoDoAssunto, type NomeDoDesenho } from '../../../lib/sinal/desenhos';
import { guia } from '../../../lib/sinal/guia';
import type { Recording } from '../../../types';
import EspacoDeAnuncio from '../../anuncios/EspacoDeAnuncio';
import DesenhoSinal from '../../sinal/DesenhoSinal';
import type BibliotecaDoQuest from '../biblioteca/quest/BibliotecaDoQuest';
import type { OrdemDaBiblioteca } from '../biblioteca/quest/BibliotecaDoQuest';
import { Filtros, Item, Paginas, Painel, TelaSinal, useQuantasCabem, VitrineSinal } from './pecas';

/** O alto de Livros e de Gravações: o nome da tela e a porta para trazer algo de fora. */
export function BarraDeTrazer({ titulo, aoTrazer, trazer }: { titulo: string; aoTrazer?: () => void; trazer: string }) {
  return (
    <>
      <h1 className="st-nome">{titulo}</h1>
      {aoTrazer && (
        <button type="button" className="st-b o e" onClick={aoTrazer} data-testid="trazer">
          {trazer}
        </button>
      )}
    </>
  );
}

const TIPOS = ['video', 'audio', 'document'] as const;
const nomeDoTipo = (tipo: Recording['type']) =>
  tipo === 'video' ? t('Vídeo') : tipo === 'document' ? t('Texto') : t('Áudio');
const ORDENS: OrdemDaBiblioteca[] = ['recentes', 'az', 'palavras'];
const nomeDaOrdem = (o: OrdemDaBiblioteca) =>
  o === 'palavras' ? t('Mais palavras') : o === 'az' ? t('A–Z') : t('Mais recentes');

/** O desenho de uma gravação: pelo assunto do título; sem assunto reconhecido, o do tipo de mídia. */
export const desenhoDaGravacao = (g: Pick<Recording, 'title' | 'type'>): NomeDoDesenho => {
  const assunto = assuntoDoTitulo(g.title);
  return assunto ? desenhoDoAssunto(assunto) : g.type;
};

function nomeDoIdioma(codigo?: string): string {
  const base = (codigo ?? '').split('-')[0].toLowerCase();
  if (!base) return '';
  try {
    const nome = new Intl.DisplayNames([idiomaDaInterface()], { type: 'language' }).of(base) ?? base;
    return nome.charAt(0).toLocaleUpperCase() + nome.slice(1);
  } catch {
    return base;
  }
}
const duracao = (g: Recording) => (/\d:\d/.test(g.durationStr) ? g.durationStr : '');

/**
 * GRAVAÇÕES NO DESENHO DO SINAL (flag `visual_sinal`; protótipo "Frasy Sinal"): a escolhida em partículas, com o que ela é e o
 * botão de abrir; ao lado, a busca, o tipo e as gravações em páginas. Recebe o mesmo que `BibliotecaDoQuest`; o que se faz
 * com uma gravação além de abrir e jogar mora em "Mais opções".
 */
export default function GravacoesSinal({
  gravacoes,
  total = gravacoes,
  ordem,
  aoTrocarOrdem,
  aoAbrir,
  aoJogar,
  aoRevisar,
  aoCapturar,
  aoImportar,
  aoFixar,
  aoRenomear,
  aoExcluir,
  aoExportar,
  aoRetomar,
  busca,
  aoBuscar,
  conteudo,
}: ComponentProps<typeof BibliotecaDoQuest>) {
  const [tipo, setTipo] = useState<Recording['type'] | 'todas'>('todas');
  const [vista, setVista] = useState<string | null>(null);
  const [pagina, setPagina] = useState(0);
  const { setLugar, colunas, porPagina } = useQuantasCabem(
    (w) => (w < 520 ? 1 : 2),
    () => 84,
    10,
    [3, 9],
    99,
  );

  const lista = tipo === 'todas' ? gravacoes : gravacoes.filter((g) => g.type === tipo);
  const paginas = Math.max(1, Math.ceil(lista.length / porPagina));
  const p = Math.min(pagina, paginas - 1);
  useEffect(() => setPagina(0), [tipo, busca, ordem]);
  const daPagina = lista.slice(p * porPagina, (p + 1) * porPagina);
  const grade = useEntradaDaPagina(setLugar, `${tipo}|${ordem}`, p, colunas);
  const g = lista.find((x) => x.id === vista) ?? daPagina[0];
  const buscando = !!busca?.trim();

  const baralho = g && conteudo?.daSessao(g.id);
  const semTexto = g?.pronta === false;
  const semPalavras = !!conteudo?.carregado && !baralho;
  const porQueNao = !g
    ? ''
    : semTexto
      ? g.wordCount
        ? t('Ainda processando: jogar e revisar abrem quando terminar')
        : t('Sem texto ainda: jogar e revisar precisam das palavras')
      : semPalavras
        ? t('Guarde algumas palavras dela para jogar e revisar.')
        : '';

  const sobre = g ? (
    <>
      <h2>{g.title}</h2>
      <p className="st-mt">
        {[nomeDoTipo(g.type), nomeDoIdioma(g.idioma), duracao(g), g.date].filter(Boolean).join('\u00a0 · \u00a0')}
      </p>
      {baralho && g.wordCount > 0 && (
        <div className="st-pgv">
          <i
            style={
              { '--f': `${Math.min(100, Math.round((baralho.palavras / g.wordCount) * 100))}%` } as React.CSSProperties
            }
            aria-hidden
          />
          <span>
            {tp(baralho.palavras, '{n} palavra guardada', '{n} palavras guardadas', { n: numero(baralho.palavras) })}
            {baralho.paraHoje > 0 && `, ${t('{n} para hoje', { n: numero(baralho.paraHoje) })}`}
          </span>
        </div>
      )}
      {porQueNao && (
        <p className="st-hj d" id="st-motivo" data-testid="motivo-sem-jogo">
          {porQueNao}
        </p>
      )}
      <div className="st-ac">
        <button
          type="button"
          className="st-b"
          onClick={() => aoAbrir(g)}
          {...guia('gravacao-abrir', t('Abra para ler e ouvir'), { espera: 13 })}
        >
          {t('Abrir')}
        </button>
        <button
          type="button"
          className="st-b o"
          disabled={!!porQueNao}
          aria-describedby={porQueNao ? 'st-motivo' : undefined}
          onClick={() => aoJogar(g)}
        >
          {t('Jogar com esta')}
        </button>
        <Painel rotulo={t('Mais opções')} nome="mais-da-gravacao">
          <Item desligado={!!porQueNao} aoClicar={() => aoRevisar(g)}>
            {t('Revisar as palavras dela')}
          </Item>
          {aoExportar && <Item aoClicar={() => aoExportar(g)}>{t('Exportar')}</Item>}
          {aoFixar && <Item aoClicar={() => aoFixar(g)}>{g.pinned ? t('Desafixar') : t('Fixar no topo')}</Item>}
          {aoRenomear && <Item aoClicar={() => aoRenomear(g)}>{t('Renomear')}</Item>}
          {aoRetomar && g.type === 'audio' && <Item aoClicar={() => aoRetomar(g)}>{t('Retomar a captura')}</Item>}
          {aoExcluir && (
            <Item perigo aoClicar={() => aoExcluir(g)}>
              {t('Excluir')}
            </Item>
          )}
        </Painel>
      </div>
    </>
  ) : total.length === 0 && !buscando ? (
    <>
      <h2>{t('Sua biblioteca começa aqui')}</h2>
      <p className="st-hj">
        {t('Nada gravado ainda. O que você capturar aparece aqui, pronto para abrir, jogar e revisar.')}
      </p>
      <div className="st-ac">
        <button type="button" className="st-b" onClick={aoCapturar}>
          {t('Começar uma captura')}
        </button>
      </div>
    </>
  ) : (
    <div data-testid="busca-sem-resultado">
      <h2>{t('Nada com essa busca')}</h2>
      <p className="st-hj">{t('Nenhuma gravação tem “{busca}” no título.', { busca: busca?.trim() ?? '' })}</p>
      <div className="st-ac">
        <button
          type="button"
          className="st-b"
          onClick={() => {
            aoBuscar?.('');
            setTipo('todas');
          }}
        >
          {t('Limpar a busca')}
        </button>
      </div>
    </div>
  );

  return (
    <TelaSinal
      nome="gravacoes"
      data-testid="gravacoes-do-sinal"
      barra={
        <BarraDeTrazer
          titulo={t('Gravações')}
          aoTrazer={conteudo?.aoTrazer ?? aoImportar}
          trazer={t('Trazer texto, áudio ou vídeo')}
        />
      }
    >
      <VitrineSinal
        rotulo={t('Gravação selecionada')}
        quem={g?.id}
        cena={g ? { tipo: 'desenho', nome: desenhoDaGravacao(g) } : { tipo: 'objeto', nome: 'fone' }}
        sobre={sobre}
      >
        <div className="st-vh">
          {aoBuscar && (
            <input
              type="search"
              autoComplete="off"
              placeholder={t('Buscar pelo nome')}
              aria-label={t('Buscar por título')}
              value={busca ?? ''}
              onChange={(e) => aoBuscar(e.target.value)}
            />
          )}
          <button
            type="button"
            className="st-b o"
            aria-label={t('Ordem: {ordem}. Trocar a ordem', { ordem: nomeDaOrdem(ordem) })}
            onClick={() => aoTrocarOrdem(ORDENS[(ORDENS.indexOf(ordem) + 1) % ORDENS.length])}
          >
            {nomeDaOrdem(ordem)}
          </button>
        </div>
        <Filtros<Recording['type'] | 'todas'>
          rotulo={t('Tipo de gravação')}
          valor={tipo}
          aoTrocar={(x) => setTipo(x)}
          opcoes={[
            { id: 'todas', rotulo: t('Todas'), n: total.length },
            ...TIPOS.map((id) => {
              const n = total.filter((x) => x.type === id).length;
              return { id, rotulo: nomeDoTipo(id), n, desligada: !n };
            }),
          ]}
        />
        <ul
          ref={grade}
          className="st-ls st-grade"
          style={{ '--k': colunas } as React.CSSProperties}
          aria-label={t('Gravações')}
        >
          {daPagina.map((x) => {
            const hoje = conteudo?.daSessao(x.id)?.paraHoje ?? 0;
            return (
              <li key={x.id}>
                <button
                  type="button"
                  data-px-grav={x.id}
                  aria-pressed={g?.id === x.id}
                  onClick={() => (g?.id === x.id && vista ? aoAbrir(x) : setVista(x.id))}
                  onDoubleClick={() => aoAbrir(x)}
                >
                  <DesenhoSinal nome={desenhoDaGravacao(x)} />
                  <span>
                    <b>{x.title}</b>
                    <small>{[nomeDoTipo(x.type), duracao(x) || x.date].filter(Boolean).join(', ')}</small>
                    {hoje > 0 ? (
                      <em>{tp(hoje, '{n} palavra para hoje', '{n} palavras para hoje', { n: numero(hoje) })}</em>
                    ) : (
                      x.pinned && <em>{t('Fixada')}</em>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
          {!daPagina.length && <li className="st-vz">{t('Nenhuma gravação com esse filtro.')}</li>}
        </ul>
        <EspacoDeAnuncio espaco="bib-infeed" formato="nativo" />
        <Paginas pagina={p} total={paginas} aoIr={setPagina} />
        {conteudo?.outro && (
          <button type="button" className="st-lk" onClick={conteudo.outro.aoIr}>
            {tp(conteudo.outro.quantas, 'Ver a gravação em {idioma}', 'Ver as {n} gravações em {idioma}', {
              idioma: conteudo.outro.nome,
            })}
          </button>
        )}
      </VitrineSinal>
      <div hidden>{conteudo?.ficha}</div>
    </TelaSinal>
  );
}
