/* Traz o CSS das peças que usa (a folha de baixo e as linhas da confirmação). */
import '../../../../styles/capturaNoCelular.css';
import '../../../../styles/exportacao.css';

import { useEffect, useMemo, useRef, useState } from 'react';

import { type AudioDevice, listDevices, onDeviceChange } from '../../../../lib/audioDevices';
import { t } from '../../../../lib/i18n';
import { detectarSaidasVirtuais } from '../../../../lib/voz/dispositivoVirtual';
import { criarSaidaParaChamada, type SaidaParaChamada } from '../../../../lib/voz/saidaParaChamada';
import FolhaDeBaixo from '../celular/FolhaDeBaixo';

type Teste = 'nao-feito' | 'tocando' | 'perguntando' | 'ouviu' | 'nao-ouviu' | 'falhou';

/**
 * A FOLHA DA SAÍDA PARA A CHAMADA (`interprete-conversa-virtual`, tarefa 3.2; chave `virtualSaida`, desligada).
 * Guia a pessoa a mandar a tradução da SUA voz para a chamada por um microfone virtual (VB-Cable no Windows,
 * BlackHole no macOS): detecta o cabo pelo nome, deixa escolher a saída, toca um tom de teste e PERGUNTA se o outro
 * lado ouviu. O app não presume que o teste funcionou: só "Usar esta saída" depois do "Sim, ouviram".
 * Sem cabo, a conversa virtual segue só com legenda; a folha explica como instalar.
 */
export default function FolhaDaSaidaParaChamada({
  aoConfirmar,
  aoFechar,
  criarSaida = criarSaidaParaChamada,
}: {
  /** A saída que a pessoa confirmou ter ouvido do outro lado. */
  aoConfirmar: (deviceId: string) => void;
  aoFechar: () => void;
  /** Troca nos testes: o `AudioContext` de verdade não existe fora do navegador. */
  criarSaida?: () => SaidaParaChamada;
}) {
  const folha = useRef<HTMLDialogElement>(null);
  const saida = useRef<SaidaParaChamada | null>(null);
  const [saidas, setSaidas] = useState<AudioDevice[]>([]);
  const [escolhida, setEscolhida] = useState('');
  const [teste, setTeste] = useState<Teste>('nao-feito');
  const [suporte, setSuporte] = useState(true);

  const detectadas = useMemo(() => detectarSaidasVirtuais(saidas), [saidas]);

  useEffect(() => {
    const s = criarSaida();
    saida.current = s;
    setSuporte(s.suportada());
    let vivo = true;
    const ler = () =>
      void listDevices()
        .then((l) => {
          if (!vivo) return;
          setSaidas(l.outputs);
          s.aoMudarAsSaidas(l.outputs.map((o) => o.deviceId));
        })
        .catch(() => {
          /* sem lista de dispositivos: a folha mostra o guia */
        });
    ler();
    const sair = onDeviceChange(ler);
    return () => {
      vivo = false;
      sair();
      void s.encerrar();
      saida.current = null;
    };
  }, [criarSaida]);

  /* A sugestão entra sozinha, sem trocar uma escolha que a pessoa já fez. */
  useEffect(() => {
    if (!escolhida && detectadas.sugerida) setEscolhida(detectadas.sugerida.deviceId);
    else if (escolhida && !saidas.some((o) => o.deviceId === escolhida)) setEscolhida('');
  }, [detectadas.sugerida, saidas, escolhida]);

  const testar = async () => {
    const s = saida.current;
    if (!s || !escolhida) return;
    setTeste('tocando');
    if (!(await s.escolher(escolhida))) return setTeste('falhou');
    setTeste((await s.tocarTom()) ? 'perguntando' : 'falhou');
  };

  const nomeDe = (o: AudioDevice, i: number) => o.label || t('Saída {n}', { n: i + 1 });

  return (
    <FolhaDeBaixo
      titulo={t('Enviar à chamada')}
      classe="pj-como-folha ad-folha"
      doPrototipo
      refDaFolha={folha}
      aoFechar={aoFechar}
    >
      <div className="pj-como ad-confirma" data-testid="folha-saida-para-chamada">
        <span className="label-mono">{t('Intérprete')}</span>
        <h2>{t('Enviar a minha tradução à chamada')}</h2>
        <p className="pj-como-ajudas">
          {t(
            'A tradução da sua voz sai por um microfone virtual, e o outro lado da chamada a ouve. Precisa de um cabo de áudio virtual instalado e de uma voz natural do app; a voz do aparelho não pode ser enviada.',
          )}
        </p>

        {!suporte ? (
          <p role="status" data-testid="saida-sem-suporte">
            {t('Escolher a saída de áudio só funciona no Chrome ou no Edge, no computador.')}
          </p>
        ) : detectadas.virtuais.length === 0 ? (
          <div data-testid="saida-sem-cabo">
            <p role="status">
              {detectadas.semRotulos
                ? t('O navegador não mostra o nome das saídas até você liberar o microfone. Libere e procure de novo.')
                : t('Não achei um microfone virtual. A conversa continua só com legenda.')}
            </p>
            <ol className="ad-lista">
              <li>
                {t(
                  'Windows: instale o VB-Cable (vb-audio.com/Cable). macOS: instale o BlackHole 2ch (existential.audio/blackhole).',
                )}
              </li>
              <li>{t('Reinicie o navegador e volte aqui: o cabo aparece na lista.')}</li>
              <li>
                {t('Na chamada (Meet, Zoom, Discord), escolha “CABLE Output” (ou “BlackHole 2ch”) como microfone.')}
              </li>
            </ol>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => void listDevices().then((l) => setSaidas(l.outputs))}
            >
              {t('Procurar de novo')}
            </button>
          </div>
        ) : (
          <div data-testid="saida-com-cabo">
            <label>
              <span>{t('Saída para a chamada')}</span>
              <select
                value={escolhida}
                data-testid="saida-escolhida"
                onChange={(e) => {
                  setEscolhida(e.target.value);
                  setTeste('nao-feito');
                }}
              >
                {saidas
                  .filter((o) => o.deviceId && o.deviceId !== 'default' && o.deviceId !== 'communications')
                  .map((o, i) => (
                    <option key={o.deviceId} value={o.deviceId}>
                      {nomeDe(o, i)}
                    </option>
                  ))}
              </select>
            </label>
            <p className="pj-como-ajudas">
              {t('Na chamada, escolha o lado “Output” do mesmo cabo como microfone. Depois toque em Testar.')}
            </p>
            <button
              type="button"
              className="btn btn-outline"
              disabled={!escolhida || teste === 'tocando'}
              onClick={() => void testar()}
              data-testid="saida-testar"
            >
              {teste === 'tocando' ? t('Tocando…') : t('Testar')}
            </button>
            {teste === 'falhou' ? (
              <p role="alert" data-testid="saida-falhou">
                {t('Não deu para tocar nessa saída. Escolha outra ou confira o cabo. A conversa segue só com legenda.')}
              </p>
            ) : null}
            {teste === 'perguntando' || teste === 'nao-ouviu' ? (
              <div role="group" aria-label={t('O outro lado ouviu o tom?')} data-testid="saida-pergunta">
                <p>{t('Numa chamada de teste, o outro lado ouviu o tom?')}</p>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setTeste('ouviu')}
                  data-testid="saida-ouviu"
                >
                  {t('Sim, ouviram')}
                </button>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setTeste('nao-ouviu')}
                  data-testid="saida-nao-ouviu"
                >
                  {t('Não ouviram')}
                </button>
                {teste === 'nao-ouviu' ? (
                  <p role="status">
                    {t(
                      'Confira se o microfone da chamada é o “Output” do cabo e se ele não está silenciado. Depois teste de novo.',
                    )}
                  </p>
                ) : null}
              </div>
            ) : null}
            {teste === 'ouviu' ? <p role="status">{t('Saída confirmada.')}</p> : null}
          </div>
        )}

        <div className="ad-confirma-pe">
          <button type="button" className="btn btn-outline" onClick={() => folha.current?.close()}>
            {t('Agora não')}
          </button>
          <button
            type="button"
            className="btn btn-solid"
            disabled={teste !== 'ouviu'}
            onClick={() => {
              aoConfirmar(escolhida);
              folha.current?.close();
            }}
            data-testid="saida-usar"
          >
            {t('Usar esta saída')}
          </button>
        </div>
      </div>
    </FolhaDeBaixo>
  );
}
