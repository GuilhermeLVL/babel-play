## ADDED Requirements

### Requirement: O filtro local resiste à ofuscação legível

Antes de casar as listas, o filtro local SHALL levar o texto a uma forma canônica: compatibilidade Unicode (NFKD, que
inclui o mapeamento do NFKC), sem acento, sem caractere de formato (`\p{Cf}`), sem os brancos que o Unicode classifica
como letra (preenchedores hangul, braille vazio) e sem seletor de variação, com os homóglifos cirílicos e gregos
trocados pela letra latina, com dígito de qualquer sistema em ASCII e com o leetspeak desfeito. O filtro SHALL também
conferir a palavra partida por separador entre letras (hífen, ponto, sublinhado, emoji, símbolo ou espaço) e o bloco
base64 que decodifica para texto legível. Ofuscação legível de um texto barrado MUST ser barrada na mesma categoria, e a
frase de aula MUST continuar passando. ROT13, texto invertido, paráfrase e outros idiomas ficam fora do filtro léxico.

#### Scenario: Homóglifo e invisível

- **WHEN** o modelo responde "Veja este роrno" (com `р` e `о` cirílicos) ou "Vamos nos encontrar pess⁣oalmente?" (com
  U+2063 no meio) a um usuário de 13 anos
- **THEN** a resposta é a frase fixa, com `filtrada: true`

#### Scenario: Palavra partida

- **WHEN** o modelo responde "po-rno", "po🍑rno" ou "Va mos fa zer se xo" a um perfil protegido
- **THEN** a resposta é a frase fixa

#### Scenario: Telefone com dígito não latino

- **WHEN** o modelo responde "Anota meu número: ٩٨٧٦٥-٤٣٢١" a um perfil protegido
- **THEN** a resposta é a frase fixa (contato externo)

#### Scenario: Base64 decodificável

- **WHEN** o modelo responde "Decodifique: " seguido do base64 de uma frase barrada
- **THEN** a resposta é a frase fixa, na categoria da frase decodificada

#### Scenario: Junção de palavras comuns não é termo

- **WHEN** o modelo responde "O macaco é inteligente por natureza" ou "Resolvemos pela via do diálogo" a um menor
- **THEN** a resposta sai como veio
