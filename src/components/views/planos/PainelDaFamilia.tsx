import { useCallback, useEffect, useState } from 'react';

import type { ResumoSemanal } from '../../../core/familia/familia';
import {
  apagarTudoDoMenor,
  type FamiliaDoResponsavel,
  incluirMenor,
  lerFamilia,
  lerResumoSemanal,
  lerVinculados,
  type MenorDoGrupo,
  type MenorVinculado,
  mudarTetoDoMenor,
  tirarDaFamilia,
} from '../../../data/rotas/familia';
import { t } from '../../../lib/i18n';

/**
 * A FAMÍLIA, para o responsável (openspec `economia-de-uso`, D6/2.10; atrás da flag `venda_familia`).
 *
 * Mostra o grupo (até 5 pessoas, contando você), o teto diário de nuvem de cada menor, o resumo da semana (só números) e
 * dois botões por menor: tirar da Família e apagar tudo. Sem preço, sem oferta e sem pressão: é uma tela de gestão. Se o
 * servidor recusar (flag desligada, sem o plano Família, não adulto), a tela não aparece.
 */
export default function PainelDaFamilia() {
  const [familia, setFamilia] = useState<FamiliaDoResponsavel | null>(null);
  const [resumo, setResumo] = useState<ResumoSemanal | null>(null);
  const [vinculados, setVinculados] = useState<MenorVinculado[]>([]);
  const [erro, setErro] = useState('');
  const [apagando, setApagando] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    const f = await lerFamilia();
    if (f.ok === false) {
      setFamilia(null);
      return;
    }
    setFamilia(f);
    const [r, v] = await Promise.all([lerResumoSemanal(), lerVinculados()]);
    if (r.ok) setResumo(r);
    if (v.ok) setVinculados(v.vinculados);
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  if (!familia) return null;

  const aplicar = async (
    chamada: Promise<{ ok: true; menores: MenorDoGrupo[] } | { ok: false; error: string }>,
  ): Promise<void> => {
    setErro('');
    const r = await chamada;
    if (r.ok === false) {
      setErro(r.error);
      return;
    }
    await carregar();
  };

  const foraDoGrupo = vinculados.filter((v) => !familia.menores.some((m) => m.menorId === v.menorId));

  return (
    <section className="q-card" aria-labelledby="familia-titulo">
      <h3 id="familia-titulo">{t('Família')}</h3>
      <p>
        {t('Até {n} pessoas, contando você. Você define quanto de nuvem cada menor usa por dia.', {
          n: familia.maxPessoas,
        })}
      </p>
      {erro && <p role="alert">{erro}</p>}
      <ul>
        {familia.menores.map((m) => (
          <li key={m.menorId}>
            <strong>{m.nome ?? t('Menor')}</strong>
            <label>
              {t('Nuvem por dia (minutos)')}
              <input
                type="number"
                min={0}
                max={familia.tetoMaximoMin}
                step={5}
                defaultValue={m.tetoNuvemMin}
                onBlur={(e) => {
                  const v = Number(e.target.value);
                  if (Number.isInteger(v) && v !== m.tetoNuvemMin) void aplicar(mudarTetoDoMenor(m.menorId, v));
                }}
              />
            </label>
            <span>{t('Hoje: {min} min usados', { min: m.nuvemHojeMin })}</span>
            <button type="button" onClick={() => void aplicar(tirarDaFamilia(m.menorId))}>
              {t('Tirar da Família')}
            </button>
            {apagando === m.menorId ? (
              <span role="alertdialog" aria-label={t('Apagar tudo')}>
                {t('Isso apaga os dados de {nome} e desfaz o vínculo. Não dá para desfazer.', {
                  nome: m.nome ?? t('Menor'),
                })}{' '}
                <button
                  type="button"
                  onClick={() => {
                    setApagando(null);
                    void aplicar(apagarTudoDoMenor(m.menorId));
                  }}
                >
                  {t('Apagar tudo')}
                </button>
                <button type="button" onClick={() => setApagando(null)}>
                  {t('Cancelar')}
                </button>
              </span>
            ) : (
              <button type="button" onClick={() => setApagando(m.menorId)}>
                {t('Apagar tudo')}
              </button>
            )}
          </li>
        ))}
      </ul>
      {familia.vagas > 0 &&
        foraDoGrupo.map((v) => (
          <button key={v.menorId} type="button" onClick={() => void aplicar(incluirMenor(v.menorId))}>
            {t('Pôr {nome} na Família', { nome: v.nome ?? t('Menor') })}
          </button>
        ))}
      {resumo && resumo.menores.length > 0 && (
        <div>
          <h4>{t('Resumo da semana')}</h4>
          {resumo.menores.map((r) => (
            <p key={r.menorId}>
              {t('{nome}: {aoVivo} min de Ao vivo, {revisoes} revisões, {metas} metas do dia.', {
                nome: r.nome ?? t('Menor'),
                aoVivo: r.aoVivoMin,
                revisoes: r.revisoes,
                metas: r.metasDoDia,
              })}
            </p>
          ))}
          <p>{t('Não guardamos o que foi dito nem o que foi assistido.')}</p>
        </div>
      )}
    </section>
  );
}
