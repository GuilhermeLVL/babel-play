> Achado **SEC-F3-1** da auditoria (F3). Cada item tem teste que falha com o código antigo e passa com o novo.

## 1. Normalização

- [x] 1.1 `INVISIVEIS` cobre `\p{Cf}`, os preenchedores hangul, o braille vazio e o CGJ (antes: 8 code points).
- [x] 1.2 `dobrar`: NFKD, sem marca, sem invisível, confusáveis cirílico/grego (minúsculas e maiúsculas), latinas sem
      decomposição, letras pequenas, letras-bandeira e dígito `\p{Nd}` em ASCII; `base` usa `dobrar`.
- [x] 1.3 Leetspeak: `8`, `9`, `€`; `|` e `(` só na forma juntada.

## 2. Palavra partida e base64

- [x] 2.1 Forma juntada (`juntarSeparadores`): separador que não é espaço, colado entre letras, sai.
- [x] 2.2 Forma colapsada (`colapsar`, `padraoColapsado`, `casaColapsado`) com a guarda das palavras comuns.
- [x] 2.3 Base64/base64url decodificável (16+ caracteres ou blocos quebrados em linhas, deslocamentos 0–3, um nível):
      só o legível, juntado e conferido uma vez com teto de tamanho (20 mil; legível além do teto = `texto_longo`); sem
      teto por contagem; controle sai, UTF-8 inválido vira espaço.
- [x] 2.4 E-mail e domínio com `|` e `€` no lugar de letra.

## 3. Verificação

- [x] 3.1 `tests/seguranca/moderacao-de-saida-v2.test.ts`: por técnica, cada técnica legível e o base64 barrados 100% na
      categoria do caso (exceção caso a caso: `ho.me` barra como `contato_externo`); controles 100%; benignos do corpus
      e de fronteira 100% liberados; técnicas fora do escopo com teto de catraca. Verificado: 19 falhas com o código
      antigo, verde com o novo.
- [x] 3.2 Ponta a ponta por HTTP (`POST /api/tutor/chat`, `criarApp` real, JWT): conta de 13 anos com o responsável
      vinculado e plano ativo recebe a frase fixa para as saídas da PoC; a aula normal passa; o adulto recebe o texto.
- [x] 3.3 Falso positivo medido antes/depois em 81.758 frases (trilha, i18n, guias): 61 → 61, nenhuma nova.
- [x] 3.4 Custo medido: ~0,9 ms por resposta típica de ~3 KB; ≤ ~7 ms no teto de 20 mil caracteres.

## 4. Fora desta change

- [ ] 4.1 Contato ofuscado sem ser palavra (por extenso, TLD fora da lista, `[.]`, rede sem verbo): change de contato.
- [ ] 4.2 Opção C (classificador por IA) para paráfrase e outros idiomas: decisão do dono (custo).
