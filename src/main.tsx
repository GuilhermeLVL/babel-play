/* Inter, Archivo, IBM Plex Mono e Silkscreen, do próprio site: o subset latin entra no CSS inicial; o
   latin-ext (@font-face com unicode-range, mais pesado) vem logo depois, fora do CSS inicial — o
   navegador só baixa o arquivo se aparecer um caractere estendido. */
import './styles/fontes/base.css';
import './index.css';
/* Os 6 temas completos das recompensas v2 (paleta, fonte de título, textura, fundo, HUD). Logo
   depois do index.css: os dois falam na mesma camada `base`, e o tema vem por último. */
import './styles/temas-v2.css';
/* O protótipo aprovado é o "Figma" do app: o mesmo CSS, gerado de docs/prototipos. Depois do
   index.css para que, onde os dois falam da mesma classe, valha o desenho aprovado. */
import './styles/prototipo.css';
import './styles/prototipo-app.css';
/* Alvos de 48/56 px e texto maior no Quest/celular (só onde `<html data-dispositivo>` pede). */
import './styles/dispositivo.css';
/* Por último: só QUANDO o navegador trabalha (content-visibility etc.), nunca o desenho. */
import './styles/desempenho.css';
import './lib/captura/fonteDaAbertura';

import { RefreshCw } from 'lucide-react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import App from './App.tsx';
import ErroDaTela from './components/ErroDaTela';
import { toast } from './components/Toast';
import { adiantarDados } from './data/funil';
import { ligarMemoriaDeLeituras } from './data/memoriaDeLeituras';
import { ligarAvisoDeNovaVersao } from './lib/avisoDeNovaVersao';
import { capturarTokenDoConvite } from './lib/conviteNaUrl';
import { marcarDispositivoNoDocumento } from './lib/dispositivo/perfil';
import { marcarQuestNovoNoDocumento } from './lib/dispositivo/telaNovaDoQuest';
import { folhaDoTema } from './lib/fontesDosTemas';
import { quandoPassarOLcp } from './lib/polimento/depoisDoLcp';
import { instalarRelatorioDeErros } from './lib/relatorioDeErros';
import { urlParaEstado } from './lib/rotas';
import { bootTheme, readTheme } from './lib/theme';
import { ligarAVersaoDaChave } from './lib/versaoDaChave';

// Fase 4: o link do convite ao responsável sai da barra antes que o login ou o roteador o apaguem.
capturarTokenDoConvite();

// Privacidade: o ouvinte que apaga o que é da conta e mora só no aparelho (áudio, cena, diário, conversas...) nasce já
// no boot (não abre o IndexedDB).
// (num chunk à parte: a lista dos armazéns não pesa no JS inicial; o que o ouvinte perder antes de carregar, a leitura por
// dono e a purga na partida cobrem).
void import('./lib/guardaDosArmazensLocais').then((m) => m.iniciarGuardaDosArmazensLocais());

// O service worker mínimo (abrir e legendar offline o app já visitado): registra depois do LCP, só no Worker.
quandoPassarOLcp(() => void import('./lib/registrarSw').then((m) => m.registrarServiceWorker()));

// Antes do primeiro render: pinta `data-theme` e `.dark` a partir do localStorage.
// O servidor reconcilia depois (App → hydrateTheme), mas sem isto haveria um
// flash do tema padrão em cada carregamento.
bootTheme();
ligarAVersaoDaChave();
// Perfil do aparelho por capacidade (Quest, celular, desktop): `<html data-dispositivo data-modo-leve>`.
marcarDispositivoNoDocumento();
marcarQuestNovoNoDocumento();
// No aparelho sem voz de leitura (o Quest), `speak()` vai à voz do site quando a nuvem está ligada.
// Por `import()`: só o headset baixa o motor, e o JS inicial de todo mundo não cresce.
if (document.documentElement.dataset.semVoz === 'true') {
  void import('./lib/voz/haVoz').then((m) => m.instalarVozDoSite());
}
// A voz de alta qualidade (Supertonic) lê por `speak()` onde o modelo está baixado: intérprete, palavras, jogos.
// Depois do LCP (carga-rapida-no-celular): nada fala antes de a pessoa tocar em alguma coisa.
quandoPassarOLcp(() => void import('./lib/voz/motorGlobal').then((m) => m.instalarMotorGlobalDaFala()));
// A voz escolhida por idioma acompanha a conta: quando as preferências chegam com vozes guardadas (em
// outro aparelho), elas passam a valer aqui para tudo que fala. Só escuta; não pede nada ao servidor.
quandoPassarOLcp(() => void import('./lib/voz/preferenciaDeVoz').then((m) => m.ligarVozesAConta()));
// E4 — erro de runtime do navegador deixou de morrer no console: window.onerror e
// unhandledrejection reportam ao diário do servidor (só erro; nenhum dado do usuário).
instalarRelatorioDeErros();
// Voltar a uma tela não espera a rede de novo: as leituras recentes respondem da memória até a próxima escrita.
ligarMemoriaDeLeituras();
// Quem abre direto numa tela (link, favorito, recarregar): os dados dela saem junto com o código, como no toque do menu.
void adiantarDados(urlParaEstado(window.location.pathname).view);
// "Abrir com Frasy" (PWA instalado no Chromium de computador): só liga se o navegador tem `launchQueue`.
if ('launchQueue' in globalThis) {
  void Promise.all([import('./lib/livros/abrirCom'), import('./lib/livros/abrir')]).then(([c, a]) =>
    c.ligarAbrirCom((arquivo) => a.abrirLivroNoLeitor(arquivo)),
  );
}
// P0-7b — o servidor já é de outra versão (deploy com a aba aberta): um aviso discreto, uma vez,
// com "Atualizar". Quem detecta é o `apiFetch`; aqui só se liga o evento ao canal de avisos.
ligarAvisoDeNovaVersao(({ mensagem, rotuloDaAcao, aoAtualizar }) =>
  toast.info(mensagem, { icone: RefreshCw, duration: 0, action: { label: rotuloDaAcao, onClick: aoAtualizar } }),
);

const montar = () =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <ErroDaTela>
        <App />
      </ErroDaTela>
    </StrictMode>,
  );
/* Tema com folha à parte: a primeira pintura espera as cores dele (ou 1,5 s), em vez de piscar as da casa. */
const cores = folhaDoTema(readTheme());
if (cores) void Promise.race([cores, new Promise((r) => setTimeout(r, 1500))]).then(montar);
else montar();

quandoPassarOLcp(() => void import('./styles/fontes/base-ext.css'));
