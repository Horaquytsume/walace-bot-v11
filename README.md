# walace-bot-v11
Walace Bot v11 — versão mais completa: base da prévia isolada (trilha, revisão, streak, backup e proteção entre abas) + modelo 3D ciborgue

## Músicas
O botão de músicas (aba com o nome da faixa, ex.: "Aprendendo o ABC") toca a lista definida em `index.html`, na variável `MUSICAS`:

```js
var MUSICAS=[
 {nome:"Aprendendo o ABC",arquivo:"assets/catch_the_rhythm_high.mp3"}
];
```

Para acrescentar uma música: coloque o arquivo em `assets/` e adicione uma linha `{nome:"Nome da música",arquivo:"assets/arquivo.mp3"}`. O nome aparece no botão; com mais de uma faixa, aparece o botão ⏭ para passar para a próxima.
