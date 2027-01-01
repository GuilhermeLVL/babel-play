> **Só planejamento (01/01/2027).** Nenhum código, conta, pedido de análise ou flag. A flag `anuncios` continua desligada. **[D]** marca o
> que é ato do dono.

# Anúncios no desenho novo, sem depender de uma rede só

## Why

O plano de hoje depende de uma rede, e ela recusou o site: em 22/12/2026 o AdSense respondeu "conteúdo de baixo valor", com os 21 guias no
ar. Além disso, quatro espaços do desenho antigo nunca aparecem, porque não passam na regra de pausa aprovada em 29/11/2026.

## What Changes

1. **Espaços.** Saem quatro que nunca aparecem. Entra um novo, no fim do episódio e do capítulo.
2. **Redes.** O app passa a aceitar mais de uma fonte. A primeira é própria: um cartão de patrocínio fixo, sem script de terceiro. O Google
   vem depois. As outras redes ficam com o requisito anotado, porque hoje o Frasy não se encaixa nelas.
3. **AdSense.** Só pedir nova análise quando as condições escritas em `design.md` §4 valerem.

## Não muda

- Menor de 18, idade não conferida e quem usa sem conta não veem anúncio nenhum.
- No máximo 2 anúncios comuns por dia e 10 minutos entre eles. Nunca durante legenda, intérprete, rodada ou revisão.
- Nos 3 primeiros dias da conta, no Premium e no teste, nada.
- Nenhum byte de terceiro com a flag desligada.

## Impact

Quando virar código: `src/core/anuncios/politicaDeAnuncio.ts`, `src/lib/anuncios/`, `anuncios/`, as telas que perdem ou ganham espaço e
`public/privacidade.html`. Depende de visitas (`busca-e-citacao-por-ia`) e do parecer de `anuncios-no-gratis-fechamento`.

## Fontes

Lidas em 01/01/2027; as datas são as da cópia consultada.

1. AdSense, site pronto para o AdSense (15/12/2026): https://support.google.com/adsense/answer/7299563?hl=en
2. AdSense, site que não está pronto (11/12/2026): https://support.google.com/adsense/answer/12176698?hl=en
3. AdSense, outras redes junto com o AdSense (13/12/2026): https://support.google.com/adsense/answer/9728?hl=en
4. Mediavine e Journey, requisitos: https://www.mediavine.com/?p=19304
5. Lei 15.211/2025 (ECA Digital), texto da Câmara: https://www2.camara.leg.br/legin/fed/lei/2025/lei-15211-17-setembro-2025-797997-normaatualizada-pl.pdf
6. Pesquisa anterior, com as fontes técnicas do Google (COEP, CSP, premiado): `docs/pesquisa/2026-10-21-rede-de-anuncios.md`
