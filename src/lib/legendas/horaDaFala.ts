import { idiomaDaInterface } from '../i18n';

const FORMATO: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit' };

/**
 * A hora de uma fala no histórico, no idioma da INTERFACE (pt-BR: "01:45", 24 h; en: o formato local), sem segundos.
 * Vazia quando não se sabe quando a fala fechou.
 */
export function horaDaFala(ms: number | undefined, lang: string = idiomaDaInterface()): string {
  if (!ms) return '';
  try {
    return new Intl.DateTimeFormat(lang, FORMATO).format(new Date(ms));
  } catch {
    return new Intl.DateTimeFormat(undefined, FORMATO).format(new Date(ms));
  }
}
