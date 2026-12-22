# Estúdio de mockups

Gera as imagens e os vídeos dos cards da seção Work: um MacBook Pro e um iPhone em 3D (modelos glTF reais, renderizados com three.js), com as telas gravadas de cada projeto dentro deles. Fica fora do build do site (só roda no dev server).

| Arquivo | O que faz |
|---|---|
| `capture.ts` | Grava cada site no ar desde o carregamento (desktop 1440×900 e celular 390×844): a intro toca e depois a página rola suave. Usa o relógio virtual do capture.ts da skill reanimate, então cada quadro sai exato a 30 fps. Quadros em `.reanimate/studio/<projeto>/` |
| `index.html`, `studio.js` | A cena 3D: carrega os modelos, põe os quadros gravados na tela de cada um, luz de estúdio e chão espelhado. Abra `http://localhost:5173/studio/?slug=pirate&play` para ver o loop rodando |
| `render.ts` | Renderiza cada projeto: imagem parada (`<slug>.webp`, `<slug>-sm.webp`) e o loop (`<slug>-loop.mp4`, `<slug>-loop-sm.mp4`) em `public/work/`. O loop toca a gravação uma vez e dissolve o fim no começo |

## Gerar de novo

Precisa da skill reanimate instalada (Bun, Playwright e ffmpeg vêm dela). Se ela estiver em outro lugar, aponte `REANIMATE` para a pasta `scripts/` dela.

```powershell
npm run dev
```

```powershell
$s = "$HOME/.claude/skills/reanimate/scripts/node_modules"; $env:PW_MODULE = "$s/playwright/index.mjs"; $env:FFMPEG = "$s/ffmpeg-static/ffmpeg.exe"; bun studio/capture.ts; bun studio/render.ts
```

Para um projeto só, passe o slug: `bun studio/capture.ts pirate` e `bun studio/render.ts pirate`. Para adicionar um projeto, inclua-o em `SITES` (capture.ts, com o tempo de intro e o roteiro de paradas em `tour` / `phoneTour`) e em `SLUGS` e `STILL_S` (render.ts). Cada vídeo tem um limite de peso (`BUDGET`): a qualidade desce até caber. A captura de um site de 25 s leva cerca de 6 minutos por tamanho de tela; renderize um projeto por vez, senão a placa de vídeo não dá conta.

Se a porta 5173 estiver ocupada por outro projeto, rode o portfólio em outra porta e informe ao render: `npx vite --port 5174`, depois `$env:STUDIO_URL = "http://localhost:5174/studio/"` antes de `bun studio/render.ts`.

## Modelos 3D

Os modelos não vão para o repositório (cerca de 20 MB). Baixe em GLB no Sketchfab (precisa de login) e salve em `.reanimate/models/` com estes nomes:

| Arquivo | Modelo | Autor | Licença |
|---|---|---|---|
| `macbookpro16.glb` | [macbook pro M3 16 inch 2024](https://sketchfab.com/3d-models/none-8e34fc2b303144f78490007d91ff57c4) | jackbaeten | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `iphone15pro.glb` | [Apple iPhone 15 Pro Black](https://sketchfab.com/3d-models/apple-iphone-15-pro-black-6fd1283ec05d412d99a3f23b2e80e473) | polyman Studio (Polyman_3D) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |

Alterações feitas na cena: a tela de cada modelo recebe os quadros gravados dos sites e as partes de metal claro do MacBook são escurecidas (prata → Space Black). As marcas e o desenho dos aparelhos pertencem à Apple.
