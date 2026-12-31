import { baseLang } from '../../texto/idioma';
import { en } from './en';
import { es } from './es';
import { pt } from './pt';
import type { RegrasDaFala } from './regras';

const REGRAS_POR_IDIOMA: Readonly<Record<string, RegrasDaFala | undefined>> = { pt, es, en };

export const regrasDaFala = (lang: string): RegrasDaFala | undefined => REGRAS_POR_IDIOMA[baseLang(lang)];
