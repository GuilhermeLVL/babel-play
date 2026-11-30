import { getActiveProfile } from '../../../gateway/activeProfile';
import { parDoId } from '../../../gateway/adapters/bergamotModelo';
import { ID_DO_PARAKEET } from '../../../gateway/adapters/parakeetModelo';
import { expectedModelIds } from '../../../gateway/modelCache';
import { temCopiaNoAparelho } from '../../../gateway/modelManifest';
import { entradaDoParakeet, lerModeloFixo } from '../../../gateway/modeloFixo';
import {
  MODEL_DOWNLOAD_MEDIDO,
  nomeLegivelDoModelo,
  routeStt,
  type SttQuality,
  tamanhoDoDownloadMb,
} from '../../../gateway/sttRouter';
import type { CenarioDeCaptura } from '../../../lib/cenarioDeCaptura';
import { dispositivoDaRota, type PerfilDoDispositivo } from '../../../lib/dispositivo/perfil';
import type { SondaDoAparelho } from '../../../lib/dispositivo/sonda';
import { consentiuNuvemNaFala } from '../../../lib/escolhaDoProcessamento';
import { baseLang, langLabelNaUI } from '../../../lib/languages';
import type { ModeloDaCaptura } from './ModeloNoDispositivo';

/** O que a lista lê da captura. Os nomes são os da `LiveCapture` e as dependências do `useMemo` de lá. */
export interface EntradaDosModelos {
  targetLang: string;
  sourceLang: string;
  micEnabled: boolean;
  micEngine: 'browser' | 'whisper';
  autoDetectLang: boolean;
  autoDetectMyLang: boolean;
  sttQuality: SttQuality;
  temGpu: boolean;
  perfilDoAparelho: PerfilDoDispositivo;
  sondaGuardada: SondaDoAparelho | null;
  parakeetVetado: boolean;
  captureScenario: CenarioDeCaptura;
}

/**
 * OS MODELOS QUE ESTA CAPTURA VAI BAIXAR (o de transcrição que a rota escolhe e os tradutores do par), com
 * título e tamanho, como o painel "Modelo no dispositivo" os mostra. Saiu do `useMemo` de `LiveCapture.tsx`
 * (arquivo-deus da `estrutura-por-dominio-proposta`, 3.3) com o corpo idêntico; o `useMemo` e as
 * dependências dele ficam lá, na mesma posição.
 */
export function modelosDaCaptura({
  targetLang,
  sourceLang,
  micEnabled,
  micEngine,
  autoDetectLang,
  autoDetectMyLang,
  sttQuality,
  temGpu,
  perfilDoAparelho,
  sondaGuardada,
  parakeetVetado,
  captureScenario,
}: EntradaDosModelos): ModeloDaCaptura[] {
  const ouvir = baseLang(targetLang);
  const meu = baseLang(sourceLang);
  const rota = routeStt({
    contentLang: ouvir,
    micLang: micEnabled && micEngine === 'whisper' ? meu : '',
    soMicrofone: captureScenario === 'mic',
    autoDetect: autoDetectLang || autoDetectMyLang,
    quality: sttQuality,
    hasWebGpu: temGpu,
    cloudAvailable: false,
    profileId: getActiveProfile().id,
    dispositivo: dispositivoDaRota(perfilDoAparelho, sondaGuardada),
    ...entradaDoParakeet(parakeetVetado, temCopiaNoAparelho(ID_DO_PARAKEET), lerModeloFixo()),
  });
  // Só microfone: o tradutor é o da SUA fala (o mesmo sentido que `prepareModels` carrega).
  const [mtDe, mtPara] = captureScenario === 'mic' ? [meu, ouvir] : [ouvir, meu];
  return expectedModelIds(mtDe, mtPara, rota.localModel, { nuvemConsentida: consentiuNuvemNaFala() }).map((id) =>
    id === rota.localModel
      ? {
          id,
          // "Transcrição (Whisper small)", como no protótipo: o nome do modelo, legível — e
          // "Transcrição (Moonshine base)" no inglês, sem o sufixo de formato do id do Hub.
          titulo: `Transcrição (${nomeLegivelDoModelo(id)}${rota.dtype === 'q8' && !/moonshine/i.test(id) ? ' q8' : ''})`,
          // O tamanho do DTYPE que a rota pede (q8 no celular/Quest: 80 MB em vez de 209 no base).
          mbEstimado: tamanhoDoDownloadMb(id, rota.dtype) ?? undefined,
          medido: !!MODEL_DOWNLOAD_MEDIDO[id],
          transcricao: true,
        }
      : {
          id,
          // O tradutor também baixa (~113 MB por par em q8; 31 MB o Bergamot): o aviso conta os dois.
          mbEstimado: tamanhoDoDownloadMb(id) ?? undefined,
          /* "Tradutor inglês → português (opus-mt)": o protótipo escreve ↔, mas cada opus-mt traduz
             num sentido só (en-ROMANCE ou ROMANCE-en) — a seta diz o que o modelo faz. */
          titulo: /en-ROMANCE/i.test(id)
            ? `Tradutor ${langLabelNaUI('en')} → ${langLabelNaUI(baseLang(meu) === 'en' ? ouvir : meu)} (opus-mt)`
            : parDoId(id)
              ? `Tradutor ${langLabelNaUI(id.slice('bergamot/'.length).split('-')[0])} → ${langLabelNaUI('en')} (Bergamot)`
              : /ROMANCE-en/i.test(id)
                ? `Tradutor ${langLabelNaUI(baseLang(ouvir) === 'en' ? meu : ouvir)} → ${langLabelNaUI('en')} (opus-mt)`
                : `Tradutor (${id.split('/').pop()})`,
        },
  );
}
