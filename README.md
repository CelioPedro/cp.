# projeto-site

Portfólio de Célio Pedro. O hero foi construído a partir de um estudo de movimento (clone pixel a pixel de uma referência) e depois trocado pelo conteúdo do Célio: textos, busto, paleta, cards de stack e intro feita em código.

## Rodar

```powershell
npm install
npm run dev
```

Abra http://localhost:5173/ para ver com a intro, ou http://localhost:5173/?nointro para ir direto ao hero.
A intro toca uma vez por sessão do navegador. Para vê-la de novo, use o botão "Replay intro" ou abra uma aba anônima.

## Estrutura

| Arquivo | O que faz |
|---|---|
| `index.html` | Marcação do hero (nav, HUD, intro, palco, textos, botões) |
| `src/main.js` | Ordem de inicialização: intro → fontes → palco 3D → interface |
| `src/intro.js` | Intro em código: ato HELLO e ato do palco, depois a caixa que revela o hero |
| `src/core.js` | Ticker único (GSAP), rolagem suave (Lenis), utilidades |
| `src/hud.js` | Timecode, barra e capítulo do HUD |
| `src/stage/` | Cena WebGL: busto, anel de stacks, tipografia e coreografia da rolagem |
| `src/stage/director.js` | Textos do hero (`FIRST`, `LAST`), velocidade do anel (`RING_SPEED`) |
| `src/stage/stage.js` | Cards do anel (`RING`, até 12) |
| `src/work.js`, `src/work.css` | Seção 04 · Selected work: cards empilhados, revelação na rolagem, inclinação no hover |
| `src/sections.js`, `src/sections.css` | Seções 05–08: manifesto (preenche palavra por palavra), services, about (retrato em linhas de varredura, faixa de stacks) e contact com rodapé |
| `src/ui.js` | Cursor, foco nos subtítulos, troca de letras, botões magnéticos, menu que se esconde |
| `src/hero.css`, `src/intro.css` | Estilos |
| `public/work/` | Mockups (recortados no laptop) e ícones dos projetos |
| `public/stage/` | Busto: `sil-alpha.png` (recorte) e `sil-sdf.png` (campo de distância usado pela cena) |

## Créditos e licenças

- **Busto:** silhueta gerada a partir de uma foto do Unsplash (https://unsplash.com/photos/YmaaUNbHHtw), licença Unsplash: uso comercial permitido, sem atribuição obrigatória. Só o contorno é usado.
- **Projetos:** mockups e ícones do README do perfil do Célio no GitHub.
- **Logos do anel:** Simple Icons (CC0). As marcas pertencem aos seus donos. O Java usa o símbolo do OpenJDK.
- **Fontes:** Satoshi (Fontshare, licença gratuita) e JetBrains Mono (OFL).
- **Ainda derivado da referência:** a estrutura, a coreografia e boa parte do código e dos estilos do hero. Vale reescrever ou adaptar mais antes de publicar.
