/** O Vite devolve a URL do chunk do worker (sem criá-lo) com o sufixo `?worker&url`. */
declare module '*?worker&url' {
  const url: string;
  export default url;
}
