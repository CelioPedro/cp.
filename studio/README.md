# Estúdio de mockups

Gera as imagens e os vídeos dos cards da seção Work: um notebook e um celular feitos em three.js, com as telas reais de cada projeto rolando dentro deles. Fica fora do build do site (só roda no dev server).

| Arquivo | O que faz |
|---|---|
| `capture.ts` | Abre cada site no ar (desktop 1440×900 e celular 390×844) e grava os quadros enquanto a página rola, em `.reanimate/studio/<projeto>/` |
| `index.html`, `studio.js` | A cena 3D. Abra `http://localhost:5173/studio/?slug=pirate&play` para ver o loop rodando |
| `render.ts` | Renderiza cada projeto: imagem parada (`<slug>.webp`, `<slug>-sm.webp`) e loop de 8 s (`<slug>-loop.mp4`, `<slug>-loop-sm.mp4`) em `public/work/` |

## Gerar de novo

Precisa do Playwright e do ffmpeg. Aqui eles vêm da skill reanimate; aponte as variáveis para onde estiverem instalados.

```powershell
npm run dev
```

```powershell
$env:PW_MODULE = "C:/Users/celio/.claude/skills/reanimate/scripts/node_modules/playwright/index.mjs"; $env:FFMPEG = "C:/Users/celio/.claude/skills/reanimate/scripts/node_modules/ffmpeg-static/ffmpeg.exe"; bun studio/capture.ts; bun studio/render.ts
```

Para um projeto só, passe o slug: `bun studio/render.ts pirate`. Para adicionar um projeto, inclua-o em `SITES` (capture.ts) e `SLUGS` (render.ts).
