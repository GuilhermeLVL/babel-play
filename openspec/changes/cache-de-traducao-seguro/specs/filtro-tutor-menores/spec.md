## ADDED Requirements

### Requirement: A tradução por LLM passa pelo filtro para perfil protegido

Para perfil protegido, o servidor SHALL conferir a tradução de `/api/ai/mt` com o mesmo filtro das outras saídas de IA,
tanto a resposta nova quanto a que vem do cache compartilhado, ANTES de responder (SEC-F3-2). Barrada, a resposta MUST ser
502 `saida_filtrada` sem o texto, e a tradução MUST NOT ir ao cache. Para adulto declarado nada muda.

#### Scenario: Tradução envenenada no cache servida a um menor

- **WHEN** um perfil protegido pede uma frase cuja tradução no cache compartilhado tem contato externo
- **THEN** a resposta é 502 `saida_filtrada`, sem o texto e sem chamar o provedor

#### Scenario: Tradução nova barrada para um menor

- **WHEN** o provedor devolve a um perfil protegido uma tradução que o filtro barra
- **THEN** a resposta é 502 `saida_filtrada` e a tradução não vai ao cache
