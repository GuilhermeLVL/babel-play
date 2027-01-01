# Entrar, sair e a cena em computador lento

## Por quê

Relato do dono em 01/01/2027: não conseguia entrar esperando um código que nunca é enviado; "Sair e entrar com outra conta"
abria o app sem conta; no Windows, app lento e sem animação. A conferência achou mais: a home sem desenho nenhum em produção
(`CanvasTexture` fora da lista da home), "Sair" derrubando a conta em todos os aparelhos, o app abrindo antes de pedir o segundo
fator, e a cena de partículas congelando em computador ocupado e guardando isso por três dias.

## O que muda

- O desafio diz de onde vem o código e o que fazer sem o aplicativo. "Outra conta" sai e abre a tela de entrar.
- "Sair" sai deste aparelho (`scope: 'local'`).
- O app espera saber se falta o segundo fator antes de abrir. Recuperação de senha com 2FA pede o código antes da senha nova.
- Trocar senha ou e-mail: a conta com 2FA confirma com o código; a comum manda o captcha.
- A home usa a mesma lista de peças do `three` que o app, com teste.
- O fôlego da cena não conta a abertura nem a página presa (com teto), tenta o menor degrau antes de parar, tenta de novo uma vez e
  guarda a parada por seis horas. Em tela acima de ~165 Hz, desenha a metade dos quadros.
- Ajustes → Aparência explica por que a cena está parada.

## Não verificado

Nenhuma medição num Windows com placa de vídeo: a reprodução foi no Chrome do CI, com o processador freado e a placa simulada.
