/**
 * ESPELHAMENTO DE APARÊNCIA entre dois documentos (a janela principal → a janela flutuante do
 * overlay, aberta via Document Picture-in-Picture).
 *
 * O BUG QUE ISTO CORRIGE. A sincronia antiga copiava `data-theme` e as classes, e observava
 * apenas `['class','data-theme']`. Só que duas coisas essenciais NÃO moram em atributo nenhum
 * desses — moram no `style` INLINE da raiz:
 *
 *   • as variáveis do tema Customizado — `appearance.ts` faz `root.style.setProperty('--custom-canvas', …)`;
 *   • a escala de fonte (A+/A−) — `App.tsx` faz `documentElement.style.fontSize = …`.
 *
 * Resultado: no tema Customizado a janela flutuante caía para sempre nos valores de reserva (a
 * paleta padrão), e mexer na paleta ao vivo não disparava o observador nem uma vez. Copiar o
 * `style` inteiro seria pior (levaria junto estado transitório de layout), então copiamos o que
 * é APARÊNCIA: as variáveis CSS declaradas e o tamanho da fonte.
 *
 * Está aqui, fora do componente, porque dentro de um `useEffect` isto era intestável — e é
 * exatamente o tipo de regra (quais propriedades atravessam a fronteira) que merece teste.
 */

/** O necessário para reproduzir a aparência de um documento em outro. */
export interface AppearanceSnapshot {
  /** Valor de `data-theme` na raiz ('babel', 'vercel'…). */
  theme: string;
  /** `className` da raiz — carrega a classe `dark`. */
  rootClass: string;
  /** `className` do body — algumas regras (modo desempenho) miram nele. */
  bodyClass: string;
  /** Variáveis CSS declaradas inline na raiz (`--custom-accent` etc.). */
  inlineVars: Record<string, string>;
  /** `style.fontSize` da raiz — a escala de fonte do app. */
  fontSize: string;
  /** `data-visual` da raiz: o desenho do Sinal veste também a janela flutuante. */
  visual: string | null;
  /** Os outros `data-*` da raiz de que o CSS dos temas depende (`QUE_ATRAVESSAM`); `null` = a raiz não tem. */
  marcas: Record<string, string | null>;
}

/** A letra escolhida em Acessibilidade, a letra e os cantos do tema, e o jeito de as partes chegarem. */
const QUE_ATRAVESSAM = ['data-fonte', 'data-em-forma', 'data-chega'] as const;

/** Interface mínima que `readAppearance`/`applyAppearance` precisam — facilita o teste. */
export interface StyledElement {
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
  removeAttribute?(name: string): void;
  className: string;
  style: {
    length?: number;
    item?(index: number): string;
    getPropertyValue(prop: string): string;
    setProperty(prop: string, value: string): void;
    fontSize: string;
  };
}

/**
 * AS CLASSES QUE NÃO ATRAVESSAM. `px-com-cursor` diz que ESTE documento tem o cursor de ponto com anel
 * (`lib/polimento/cursor.ts`) e por isso esconde o do sistema. A janela flutuante não tem esse cursor:
 * com a classe copiada, o ponteiro sumia dentro dela. Antes quem protegia a janela era um `:has(.px-cursor)`
 * na regra do CSS, que obrigava o navegador a reexaminar a árvore inteira a cada nó que entrava no
 * documento (auditoria de desempenho de 10/10/2026); agora a classe simplesmente não vai.
 */
const SO_DO_DOCUMENTO_PRINCIPAL = new Set(['px-com-cursor']);

/** As classes da raiz que valem também na janela flutuante. */
export function classesQueAtravessam(classes: string): string {
  return classes
    .split(/\s+/)
    .filter((c) => c && !SO_DO_DOCUMENTO_PRINCIPAL.has(c))
    .join(' ');
}

/** Lê a aparência atual de um documento. */
export function readAppearance(root: StyledElement, body: StyledElement): AppearanceSnapshot {
  const inlineVars: Record<string, string> = {};
  const total = root.style.length ?? 0;
  for (let i = 0; i < total; i++) {
    const prop = root.style.item?.(i);
    // Só variáveis CSS. Propriedades normais (display, overflow…) são estado de layout da
    // janela de origem e não têm por que atravessar.
    if (prop && prop.startsWith('--')) inlineVars[prop] = root.style.getPropertyValue(prop);
  }
  return {
    theme: root.getAttribute('data-theme') || 'babel',
    rootClass: classesQueAtravessam(root.className),
    bodyClass: body.className,
    inlineVars,
    fontSize: root.style.fontSize || '',
    visual: root.getAttribute('data-visual'),
    marcas: Object.fromEntries(QUE_ATRAVESSAM.map((n) => [n, root.getAttribute(n)])),
  };
}

/** Aplica a aparência lida em outro documento (o da janela flutuante). */
export function applyAppearance(root: StyledElement, body: StyledElement, snap: AppearanceSnapshot): void {
  root.setAttribute('data-theme', snap.theme);
  root.className = snap.rootClass;
  body.className = snap.bodyClass;
  for (const [prop, value] of Object.entries(snap.inlineVars)) {
    root.style.setProperty(prop, value);
  }
  if (snap.fontSize) root.style.fontSize = snap.fontSize;
  if (snap.visual) root.setAttribute('data-visual', snap.visual);
  for (const [nome, valor] of Object.entries(snap.marcas))
    if (valor === null) root.removeAttribute?.(nome);
    else root.setAttribute(nome, valor);
}

/** Atributos que o observador precisa vigiar para não perder nenhuma das mudanças acima. */
export const APPEARANCE_ATTRS = [
  'class',
  'data-theme',
  'data-visual',
  'data-fonte',
  'data-em-forma',
  'data-chega',
  'data-particulas',
  'style',
] as const;
