/* Quem já está conectado neste navegador não precisa de "Entrar" nem de "Criar conta": o cabeçalho do site oferece "Abrir o
   Frasy". Só olha se há sessão guardada (a mesma chave que o app usa); nada é lido além disso nem sai do aparelho. */
(function () {
  try {
    var caixa = document.querySelector('.topo .entrar');
    if (!caixa) return;
    var chave = Object.keys(localStorage).find(function (k) {
      return /^sb-.+-auth-token$/.test(k);
    });
    if (!chave) return;
    var guardado = localStorage.getItem(chave) || '';
    /* O convidado também tem uma sessão guardada, mas não tem conta. */
    var texto = guardado.indexOf('base64-') === 0 ? atob(guardado.slice(7).replace(/-/g, '+').replace(/_/g, '/')) : guardado;
    if (!/"access_token"/.test(texto) || /"is_anonymous":\s*true/.test(texto)) return;
    var abrir = document.createElement('a');
    abrir.className = 'botao';
    abrir.href = '/app';
    abrir.textContent = 'Abrir o Frasy';
    caixa.replaceChildren(abrir);
  } catch {
    /* sem armazenamento: ficam os dois botões */
  }
})();
