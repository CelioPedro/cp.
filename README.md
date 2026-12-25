# projeto-site

Portfólio de Célio Pedro. O hero foi construído a partir de um estudo de movimento (clone pixel a pixel de uma referência) e depois trocado pelo conteúdo do Célio: textos, busto, paleta, cards de stack e intro feita em código.

## Rodar

```powershell
npm install
npm run dev
```

Abra http://localhost:5173/ para ver com a intro, ou http://localhost:5173/?nointro para ir direto ao hero.
A intro toca uma vez por sessão do navegador. Para vê-la de novo, use "Intro" na barra do topo (no celular, "Rever a intro" no menu) ou abra uma aba anônima.

## Estrutura

| Arquivo | O que faz |
|---|---|
| `index.html` | Marcação do hero (nav, HUD, intro, palco, textos, botões) |
| `src/main.js` | Ordem de inicialização: intro → fontes → palco 3D → interface |
| `src/intro.js` | Intro em código: ato OLÁ e ato do palco, depois a caixa que revela o hero |
| `src/core.js` | Ticker único (GSAP), rolagem suave (Lenis), utilidades |
| `src/hud.js` | Timecode, barra e capítulo do HUD |
| `src/stage/` | Cena WebGL: busto, anel de stacks, tipografia e coreografia da rolagem |
| `src/stage/director.js` | Textos do hero (`FIRST`, `LAST`), velocidade do anel (`RING_SPEED`) |
| `src/stage/stage.js` | Cards do anel (`RING`, até 12) |
| `src/work.js`, `src/work.css` | Seção 04 · Selected work: cards empilhados, revelação na rolagem, inclinação no hover |
| `src/sections.js`, `src/sections.css` | Seções 05–08: manifesto (preenche palavra por palavra), services, about (retrato editorial com revelação e inclinação no hover, faixa de stacks) e contact com rodapé |
| `src/ui.js` | Cursor, foco nos subtítulos, troca de letras, botões magnéticos, menu que se esconde |
| `src/menu.js`, `src/menu.css` | Menu de tela cheia do celular |
| `src/consent.js`, `src/consent.css` | Aviso de cookies, Google Tag Manager (só depois do aceite) e eventos `whatsapp_click` (`posicao`) e `intro_skip` no `dataLayer` |
| `privacidade/index.html`, `src/privacy.js`, `src/privacy.css` | Página de privacidade, onde dá para mudar a escolha |
| `src/hero.css`, `src/intro.css` | Estilos |
| `public/work/` | Mockups dos projetos (imagem parada e loop em vídeo) e ícones |
| `studio/` | Estúdio que gera esses mockups em 3D a partir dos sites no ar (veja `studio/README.md`) |
| `public/about/` | Retrato do Célio em preto e branco com granulação (`portrait.webp` e `portrait-sm.webp`) |
| `public/stage/` | Busto: `sil-alpha.png` (recorte) e `sil-sdf.png` (campo de distância usado pela cena) |

## Créditos e licenças

- **Busto:** silhueta gerada a partir de uma imagem licenciada do Designi (licença do Célio). Só a cabeça e o pescoço vêm da foto, e só o contorno; os ombros são desenhados.
- **Projetos:** mockups gerados pelo `studio/` a partir das telas dos próprios sites; ícones do README do perfil do Célio no GitHub.
- **Aparelhos dos mockups (CC BY 4.0):** "macbook pro M3 16 inch 2024" de jackbaeten e "Apple iPhone 15 Pro Black" de polyman Studio, ambos no Sketchfab; telas substituídas e MacBook escurecido. Links em `studio/README.md`. Marcas e desenho dos aparelhos são da Apple.
- **Logos do anel:** Simple Icons (CC0). As marcas pertencem aos seus donos. O Java usa o símbolo do OpenJDK.
- **Fontes:** Satoshi (Fontshare, licença gratuita) e JetBrains Mono (OFL).
- **Ainda derivado da referência:** a estrutura, a coreografia e boa parte do código e dos estilos do hero. Vale reescrever ou adaptar mais antes de publicar.
