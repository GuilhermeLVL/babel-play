/**
 * A PALAVRA NA FRASE É A QUE O DESENHO MOSTRA? (openspec `desenhos-que-se-entendem`)
 *
 * Cada palavra tem um desenho só, mas muita palavra comum do inglês tem mais de um sentido: "bank" desenha o banco de dinheiro, e
 * em Alice é a beira do rio; "used to" não é "usar"; "went on" é continuar. Desenho errado ensina errado, então, quando a frase
 * mostra que o sentido é outro, a palavra fica sem desenho. São pistas ao redor da palavra, sem IA: na dúvida, o desenho fica.
 */
import { baseLang } from '../texto/idioma';

interface Regra {
  /** A frase diz que é outro sentido. */
  outro?: RegExp;
  /** O desenho só vale com uma destas pistas (o sentido dele é o menos comum). */
  so?: RegExp;
}

const DONO = '(?:my|your|his|her|its|our|their)';

const EN: [formas: string, regra: Regra][] = [
  [
    'bank banks',
    {
      outro:
        /\b(?:on|along|up|down) the (?:\p{L}+ )?banks?\b|\b(?:river|grassy|muddy|mossy|steep|far|opposite) banks?\b|\bbanks? of the (?:river|stream|lake|canal)/iu,
    },
  ],
  [
    'go goes going went gone',
    {
      outro:
        /\b(?:go|goes|going|went|gone) on\b(?! an? )|\bgoing to (?!the\b|an?\b|my\b|your\b|his\b|her\b|our\b|their\b|school|work\b|bed\b|church|town|sleep|see\b)\p{L}+/iu,
    },
  ],
  ['know', { outro: /[,.;!?—“"] ?you know\b ?[,.;!?—”"]/iu }],
  [
    'find found',
    { outro: /\b(?:find|found) (?:out\b|\p{L}+sel(?:f|ves)\b|it (?:very|so|rather|quite|hard|difficult|easy)\b)/iu },
  ],
  [
    'turn turned turning turns',
    {
      outro: new RegExp(
        `\\b(?:${DONO}|whose|\\p{L}+['’]s) turn\\b|\\bturn(?:ed|ing|s)? (?:in|on|off|up|down|out|them out|over)\\b|\\bturn(?:ed|ing|s)? into\\b|\\bin turn\\b`,
        'iu',
      ),
    },
  ],
  ['put', { outro: /\bput(?:ting)? (?:\p{L}+ )?(?:on|off|out|up with)\b(?! the (?:table|shelf|floor|bed|desk))/iu }],
  ['hold holding held', { outro: /\b(?:hold|holding|held) (?:on|your tongue|a (?:meeting|party|trial))\b/iu }],
  [
    'low',
    {
      outro: /\blow(?:,? [\p{L}-]+){0,2},? (?:voice|tone|whisper|murmur|sound|note|growl)s?\b|\bfeel(?:ing|s)? low\b/iu,
    },
  ],
  ['stand', { outro: /\b(?:can|could)(?:['’]t|not| not|n['’]t) stand\b/iu }],
  ['kind', { outro: /\bkinds? of\b(?! (?:you|him|her|them)\b)/iu }],
  ['best', { outro: new RegExp(`\\b${DONO} best\\b(?! friend)`, 'iu') }],
  [
    'past',
    {
      outro:
        /\b(?:half|quarter|five|ten|twenty)[- ]past\b|\b(?:go|goes|going|went|fall|fell|run|ran|running|walk\p{L}*|drove|flew|came) (?:\p{L}+ )?past\b/iu,
    },
  ],
  ['wonder', { outro: /\bno wonder\b/iu }],
  ['first', { outro: /\bat first\b/iu }],
  [
    'palm palms',
    { outro: new RegExp(`\\bpalms? of ${DONO}\\b|\\b${DONO} (?:\\p{L}+ )?palms?\\b|\\bpalm of the hand\\b`, 'iu') },
  ],
  [
    'trunk trunks',
    {
      outro:
        /\b(?:tree|elephant|car)(?:['’]s)? trunks?\b|\btrunks? of (?:the|an?|that) (?:\p{L}+ )?(?:tree|car|elephant|oak|pine)\b|\bswim(?:ming)? trunks\b/iu,
    },
  ],
  ['poker', { so: /\b(?:fire|fireplace|hearth|coals?|hot|burn\p{L}*)\b/iu }],
  [
    'cricket crickets',
    { outro: /\bplay\p{L}* cricket\b|\bcricket (?:match|team|bat|ball|player|pitch|club|ground|season|world)\b/iu },
  ],
  ['tank tanks', { outro: /\b(?:army|battle|war|soldiers?|enemy|fish|gas|fuel|oxygen|petrol)\b/iu }],
  ['organ organs', { outro: /\b(?:donors?|transplants?|internal|vital|body|human|heart|liver|kidneys?)\b/iu }],
  [
    'date dates',
    {
      outro:
        /\b(?:what|due|birth|release|expir\p{L}+|start|end|exact|later|earlier|to|of) dates?\b|\bdates? (?:of|back|from)\b/iu,
    },
  ],
  ['spring', { outro: /\bspring (?:to|up|back|into|out|forward|from)\b|\bhot spring\b/iu }],
  [
    'match matches matching',
    { so: /\b(?:light|lit|strike|struck|burn\p{L}*|fire|flame|candles?|matchbox|box of)\b/iu },
  ],
  ['seal seals sealed', { outro: /\bseal(?:ed|ing|s)? (?:the|it|an?|off|up|with|of)\b|\bsealed\b/iu }],
  ['mole moles', { outro: /\b(?:skin|cheek|face|neck|back|arm|spy|undercover)\b/iu }],
  [
    'order orders ordered ordering',
    {
      so: /\b(?:food|menu|waiter|waitress|restaurant|pizza|eat|drinks?|dinner|lunch|breakfast|coffee|meals?|table|dessert)\b/iu,
    },
  ],
  [
    'right',
    {
      outro: new RegExp(
        `\\b(?:turn|on the|to the|on|to|${DONO}) right\\b(?! (?:answer|thing|way|one|time|place|word))|\\bright (?:hand|side|arm|leg|foot|eye|ear|now|here|there|away|after|before|in|behind|up|down|into|through|at|on)\\b|\\bleft (?:and|or) right\\b`,
        'iu',
      ),
    },
  ],
  [
    'left',
    {
      outro: new RegExp(
        `\\b(?:turn|on the|to the|on|to|${DONO}) left\\b|\\bleft (?:hand|side|arm|leg|foot|eye|ear)\\b|\\b(?:nothing|something|anything|no|not|is|are|was|were|be|any|some|much|many) (?:\\p{L}+ )?left\\b|\\bright (?:and|or) left\\b`,
        'iu',
      ),
    },
  ],
  [
    'light',
    {
      outro:
        /\blight(?:er|est)?[- ](?:blue|green|brown|red|pink|gr[ae]y|weight|rain|snow|snack|meal|lunch|as)\b|\b(?:as|very|so|too|quite) light\b/iu,
    },
  ],
  /* Bill é gente (e o lagarto de Alice); a conta vem em minúscula. */
  ['bill bills', { outro: /(?<!^)\bBill\b|\bBill['’]s\b/u }],
  [
    'cross',
    {
      outro:
        /\bcross[- ]examin|\b(?:so|very|rather|quite|be|is|was|were|are|look\p{L}*|get|got) cross\b(?! the)|, cross,/iu,
    },
  ],
  /* "poor Alice", "poor little thing": é pena, não é falta de dinheiro. */
  [
    'poor',
    {
      outro:
        /\b[Pp]oor (?:\p{Lu}\p{Ll}+|(?:\p{L}+ )*(?:little|old|thing|things|child|children|animals?|creatures?|fellow|dear|soul|feet))\b/u,
    },
  ],
  /* O desenho é da torcida; o leque e o ventilador são outra coisa. */
  [
    'fan fans',
    {
      outro:
        /\bgloves?\b|\b(?:electric|ceiling|paper|hand|large|cooling|exhaust) fans?\b|\bfans? (?:herself|himself|and)\b|\bthe fan\b|\bhis fan\b/iu,
    },
  ],
  ['spot spots', { outro: /\bon the spot\b|\b(?:parking|good|nice|perfect|same) spots?\b/iu }],
  [
    'fit fits',
    { outro: /\b(?:had|have|has|having|throw\p{L}*|threw) (?:\p{L}+ )?fits?\b|\b(?:keep|get|stay) fit\b/iu },
  ],
  [
    'down',
    {
      outro:
        /\b(?:calm|slow|write|wrote|written|break|breaks|broke|broken|shut|turn|turned|settle|let|cut|tear|back|track|note)(?:ed|ing|s)? (?:\p{L}+ )?down\b/iu,
    },
  ],
  ['around', { outro: /\b(?:turn|hang|fool|mess|play|look|walk|sit|stick)(?:ed|ing|s)? around\b/iu }],
  ['top', { outro: /\bat the top of (?:\p{L}+ )*voice\b/iu }],
  ['lost', { outro: /\b(?:time|moment|minute)s? to be lost\b/iu }],
  ['filled fill', { outro: /\b(?:eyes?|air|room) (?:was |were )?fill/iu }],
  [
    'short',
    {
      outro: /\bshort (?:time|while|speech|remarks?|story|stories|answer|notice|break|of|charges|cut)\b|\bin short\b/iu,
    },
  ],
  ['board', { outro: /\bon board\b|\bboard (?:of|the|a|an|member|meeting)\b|\b(?:surf|skate|snow)board/iu }],
  [
    'release released',
    {
      outro:
        /\breleased? (?:a |an |the |their |her |his )?(?:new |first |latest )?(?:film|movie|album|song|single|version|book|game|statement)\b/iu,
    },
  ],
  [
    'shoot shooting shot',
    {
      outro:
        /\bsho(?:o)?t(?:ing)? (?:a |an |the )?(?:film|movie|video|scene|photos?|pictures?)\b|\b(?:flu|vaccine|big|long|give it a) shot\b/iu,
    },
  ],
  ['cell cells', { outro: /\bcell ?phones?\b|\b(?:prison|jail|police|locked) (?:\p{L}+ )*cells?\b/iu }],
  /* "May I…?" é pedir licença; o mês não vem antes de quem fala. */
  ['may', { outro: /\bMay (?:I|we|you|he|she|it|they|the|God|your|this|that|all)\b/u }],
  /* Gente não é mancha de tinta, e sobrenome não é cor. */
  [
    'black white brown green gray grey',
    {
      outro:
        /\b(?:black|white|brown) (?:people|person|m[ae]n|wom[ae]n|kids?|child|children|boys?|girls?|guys?|folks?|community|famil(?:y|ies)|americans?)\b|\b[Ww]hite House\b|\b(?:Mrs?|Ms|Dr|Miss)\.? (?:Black|White|Brown|Green|Gr[ae]y)\b|(?<!^|[.!?“"] ?)\b(?:Black|White|Brown|Green|Gr[ae]y)\b(?! (?:Rabbit|Queen|Sea|Friday))/u,
    },
  ],
  ['blue', { outro: /\b(?:feel(?:ing|s)?|felt) blue\b|\bout of the blue\b|\bthe blues\b/iu }],
  /* a Lebre de Março é um bicho */
  ['march', { outro: /\bMarch Hare\b/u }],
  ['yellow red', { outro: /\bred (?:tape|flags?|carpet)\b|\byellow pages\b/iu }],
];
const REGRAS: Record<string, Map<string, Regra>> = {
  en: new Map(EN.flatMap(([formas, regra]) => formas.split(' ').map((f) => [f, regra] as const))),
};

/** `true` quando a frase mostra que a palavra não é a do desenho. Sem frase, ou só a palavra, vale o desenho. */
export function emOutroSentido(palavra: string, frase: string | undefined, lang: string): boolean {
  if (!frase) return false;
  const p = palavra.toLocaleLowerCase().trim();
  const regra = REGRAS[baseLang(lang)]?.get(p);
  if (!regra || frase.trim().length <= p.length) return false;
  return regra.outro?.test(frase) === true || (regra.so !== undefined && !regra.so.test(frase));
}
