# Avaliação do projeto frente aos requisitos do trabalho

**Projeto:** ZOMBOTS: UECE Edition 2, The Revenge (Jogo 3D)
**Base analisada:** branch `develop` (commit `e5b47cb`, que já inclui o merge de `phases`)
**Data da análise:** 30/11/2026
**Testes automatizados:** `npm test` → **150/150 passando** (Node 20.20)

Legenda: ✅ atende · ⚠️ atende com ressalva · ❌ não atende

---

## Resumo

Na parte técnica, o código **atende a todos os requisitos obrigatórios** dos itens (a) e (c). Os problemas estão na **entrega** (item 4): o README não tem os links obrigatórios de slides e vídeo, e a branch `main` no GitHub contém apenas o esqueleto inicial do projeto. Também há trechos do README que descrevem versões antigas do jogo.

| Área | Situação |
| --- | --- |
| Requisitos gerais (a) | ✅ todos atendidos |
| Requisitos do Jogo 3D (c) | ✅ todos atendidos |
| Requisitos do Passeio Virtual (b) | Não se aplicam (o projeto é um jogo) |
| Entrega (item 4) | ❌ 3 pendências obrigatórias |
| Documentação | ⚠️ README desatualizado em vários pontos |

---

## 1. Requisitos gerais, item (a)

| # | Requisito | Status | Evidência no código |
| --- | --- | --- | --- |
| I | Câmera com projeção perspectiva | ✅ | `Matrix4.perspective` implementada à mão em `src/engine/matrix.js:46-51`; usada em `FPSCamera.getProjectionMatrix` (`src/engine/camera.js:30-32`) e na câmera em órbita do menu (`src/game/menu_camera.js`). FOV configurável entre 60° e 110°. |
| II | Phong com pelo menos uma luz em movimento | ✅ | Phong completo por fragmento em `src/engine/shaders.js:58-84`: ambiente + difusa `N·L` + especular `(R·V)^n` com `R = reflect(-L, N)` (Phong de fato, não Blinn-Phong). A luz spot do capacete acompanha a posição e a direção da câmera (`src/game/helmet.js:81-89`) e faz uma trajetória em arco do chão até a cabeça (`helmet.js:92-125`). Material por malha (Ks, Ns) lido do MTL. |
| III | Objeto animado por transformações geométricas | ✅ | Vários: inimigos com translação e rotação Y em direção ao jogador (`src/game/enemy.js:51-89`); pernas do jogador com **hierarquia de transformações** quadril → joelho (`src/game/character_model.js:144-148`); pente de munição girando e flutuando (`src/game/ammo_drops.js:63-64`); armas flutuando (`src/game/pickups.js:41`); voo do capacete; animação de recarga e golpes melee (`src/game/weapons.js:94-101`, `src/game/melee_view.js:62-73`). |
| IV | Pelo menos um objeto com textura | ✅ | Os três inimigos (zumbi, robô, Zombot) usam `map_Kd` → PNG 2048×2048 com UVs `vt` (`src/engine/obj_loader.js:76-77, 140-165`; amostragem em `shaders.js:60`). Mipmaps habilitados. |
| V | Pelo menos um objeto com cor sólida | ✅ | Cenário (prédios, paredes, chão, árvores), capacete, katana e corpo do jogador (`src/game/level.js`, `helmet.js:39-49`, `character_model.js`). |
| VI | Desenho exclusivamente com OpenGL ≥ 4.0 ou WebGL puro | ✅ | Só a API WebGL crua (`gl.createBuffer`, `gl.drawArrays` etc.). `package.json` não tem nenhuma dependência e não há imports de CDN. Ver ressalva R1. |
| VI (bis) | Bibliotecas apenas para álgebra linear | ✅ | Nenhuma biblioteca. A álgebra linear foi escrita à mão (`src/engine/matrix.js`, `src/engine/lighting.js`). |
| VII | Canvas só para criar o contexto | ✅ | Único uso: `canvas.getContext('webgl')` em `src/engine/gl.js:3`. Não há Canvas 2D. Ver ressalva R2. |
| VIII | Bibliotecas extras só para teclado/mouse | ✅ | Não há bibliotecas: entrada feita com eventos nativos e Pointer Lock (`src/engine/input.js`). |

## 2. Requisitos do Jogo 3D, item (c)

| # | Requisito | Status | Evidência no código |
| --- | --- | --- | --- |
| I | Câmera livre (1ª ou 3ª pessoa) com movimentação | ✅ | Primeira pessoa: WASD/setas, mouse look, corrida, pulo, escadas e andares (`src/game/player.js`, `src/engine/camera.js`). |
| II | Objetos 3D carregados de arquivos OBJ | ✅ | 3 inimigos (~100–128 mil linhas cada), 4 armas e o projétil (`assets/enemies/`, `assets/weapons/`). |
| III | Leitor de OBJ próprio | ✅ | `src/engine/obj_loader.js`: `v`, `vn`, `vt`, `f` (triangulação em leque, índices negativos), `o`, `usemtl`, `mtllib`; parser de MTL próprio (`Kd`, `Ks`, `Ns`, `map_Kd`); normais calculadas quando faltam. Coberto por testes (`tests/prototype.test.js`). |
| IV | Modelos gratuitos da internet são permitidos | ✅ | Usados. Ver pendência D4 (créditos). |
| V | Modelos autorais não são obrigatórios | ✅ | Mesmo assim, há modelos feitos no código: personagem, capacete, katana e cenário. |

## 3. Critérios de pontuação: pontos fortes e onde dá para ganhar mais

| Critério (peso) | Avaliação | Onde reforçar |
| --- | --- | --- |
| a) Projeção perspectiva e câmera | Forte: FPS completa, câmera em órbita no menu, FOV configurável, pitch limitado a ±89°. | — |
| b) Iluminação Phong | Forte: Phong por fragmento, spot com cone suave e atenuação, especular por material, luz instável (flicker). | Ver M1: uma segunda luz móvel independente da câmera deixaria a "movimentação da luz" mais evidente na apresentação. |
| c) Transformações e animações | Bom: hierarquia nas pernas e braços, objetos girando e flutuando, voo do capacete. | Ver M2: os inimigos deslizam rígidos, sem animação de caminhada. |
| d) Texturização | **O ponto mais fraco.** A textura aparece só nos inimigos e o jogo é escuro, então ela quase não aparece. | Ver M3: textura no chão e nas paredes, com UVs e repetição. |
| e) Leitor OBJ próprio | Forte. | Ver M4: uma textura por modelo. |
| f) Teclado/mouse | Forte: Pointer Lock, menu navegável por teclado, pausa ao perder o foco. | — |
| Criatividade e complexidade (25%) | Forte: NC2A com 2 andares e escada, 2 fases, 3 inimigos, 4 armas + 2 melee, mecânica da lanterna, menu, áudio. | — |
| Organização e documentação (10%) | Código bem modularizado (`engine/` separado de `game/`), 150 testes. README detalhado, mas desatualizado. | Ver D1–D4. |

---

## 4. Pendências (o que precisa ser corrigido)

### ❌ Obrigatórias para a entrega (item 4 do enunciado)

| ID | Pendência | O que fazer |
| --- | --- | --- |
| E1 | **Não há link para os slides da apresentação** no README (exigido em 4.d). | Adicionar uma seção `## Apresentação` com o link dos slides. |
| E2 | **Não há link para o vídeo de demonstração** no README (exigido em 4.e). | Gravar o vídeo e adicionar o link (YouTube ou Drive com acesso público) na mesma seção. |
| E3 | **A branch `main` do GitHub (`origin/main`) só tem o esqueleto inicial** (`README.md`, `index.html`, `main.js` e pastas vazias). O jogo completo está em `develop`. Quem abrir o repositório vê a `main` primeiro (exigido em 4.a). | Abrir um PR `develop → main` e fazer o merge, ou mudar a branch padrão do repositório. |
| E4 | Não foi possível confirmar se o repositório é **público** (o `gh` não está instalado nesta máquina). | Conferir em *Settings → General → Danger Zone → Change visibility*. |

> Observação: o prazo do enunciado era **26/11 às 09h00**. Se o link já foi enviado, vale confirmar que a `main` tem o código antes da correção pelo professor.

### ⚠️ Documentação (afeta o critério de 10%)

| ID | Pendência | Onde |
| --- | --- | --- |
| D1 | O README contradiz o jogo atual: | |
| | • "Não há ondas ou progressão nesta etapa", mas existem 2 fases, sendo a 2ª por ondas | `README.md:270` |
| | • "A reserva continua infinita, sem coleta de munição", mas a munição agora é limitada e há pentes que caem dos inimigos | `README.md:294`, tabela de controles ("reserva infinita") |
| | • "a gravidade traz o jogador de volta a Y = 0; não há suporte a plataformas", mas há andares e escada | `README.md:183` |
| | • "Corra contra as quatro paredes e os dois blocos", texto do protótipo antigo | `README.md:246` |
| | • "Protótipo minimalista… arena delimitada", que não descreve mais o jogo | `README.md:4` |
| | • "Power-ups e vitória não fazem parte desta etapa", sendo que o fim das fases existe | `README.md:304` |
| D2 | A árvore de diretórios da seção *Arquitetura* está incompleta: faltam `weapons.js`, `pickups.js`, `melee.js`, `melee_view.js`, `menu*.js`, `settings.js`, `combat.js`, `audio.js`, `input.js` e as pastas `assets/enemies`, `assets/weapons` e `assets/audio`. | `README.md:52-95` |
| D3 | O README diz que os testes exigem "Node.js 22 ou superior", mas eles passam no Node 20. | `README.md:235` |
| D4 | Não há **créditos dos modelos 3D e sons** baixados da internet (autor, site e licença). Mesmo sendo permitidos, citar a fonte evita questionamento. | Nova seção no README |
| D5 | Há duas seções repetidas sobre como rodar o jogo ("Para rodar" e "Executar"). | `README.md:6-26` |

### Melhorias recomendadas (não obrigatórias, mas sobem a nota)

| ID | Melhoria | Por quê | Como |
| --- | --- | --- | --- |
| M1 | Uma **segunda luz que se move sozinha**, como uma sirene girando ou uma lâmpada pendurada balançando. | Hoje a luz se move porque acompanha a câmera. Isso atende ao requisito, mas uma luz com movimento próprio deixa o item II evidente na apresentação, sem precisar explicar. | O shader tem um único slot de luz pontual. Trocar `u_lightPos` e os demais uniforms por arrays (`uniform vec3 u_lightPos[N]`) e somar as luzes em um laço no fragment shader. |
| M2 | **Animação dos inimigos ao andar** (balanço vertical e inclinação). | A animação de fallback em `enemy.js:91-92` já tem esse balanço (`bob`), mas o caminho que usa o OBJ (`enemy.js:79-89`) não aplica. | Aplicar o mesmo `bob` e uma pequena rotação Z/X na `modelMatrix` do OBJ. |
| M3 | **Texturas no cenário** (piso, paredes, asfalto). | É o critério d) "Texturização 3D". Hoje a textura só existe nos inimigos, que ficam no escuro. | Adicionar UVs em `Mesh.box`/`Mesh.plane` (`src/engine/mesh.js`), carregar as imagens com o `loadTexture` que já existe e usar `gl.REPEAT` com UVs escalados pelo tamanho da peça. Usar imagens com lado em potência de 2, porque o WebGL 1 exige isso para mipmaps e repetição. |
| M4 | O leitor de OBJ aceita **uma única textura por modelo**: ele guarda só o último `usemtl` (`obj_loader.js:54, 106-108`). | Com os modelos atuais não há problema (cada um tem um material), mas um modelo novo com várias texturas seria renderizado errado. | Separar a malha em grupos por material, cada um com sua textura e seu `drawArrays(first, count)`. |
| M5 | Uma tela de **vitória** ao concluir a fase 2. | Hoje só aparece o texto no HUD. Uma tela final fecha o ciclo do jogo na demonstração. | Reutilizar `showOverlay` (`game_main.js:152`) quando `PhaseManager` terminar a última fase. |

### Ressalvas para preparar na apresentação

| ID | Ponto | Argumento sugerido |
| --- | --- | --- |
| R1 | O projeto usa **WebGL 1** (GLSL ES 1.00), não WebGL 2. | O enunciado pede "WebGL puro" sem fixar versão, então está atendido. O pipeline é todo programável (shaders próprios, sem pipeline fixo), que é o que o "OpenGL ≥ 4.0" quer garantir. Migrar para WebGL 2 é opcional. |
| R2 | O menu e o HUD são **HTML/CSS por cima do canvas**. | Eles não desenham nada na cena: todo o 3D, inclusive o fundo do menu, é renderizado pelo WebGL. Não há Canvas 2D. O README já explica isso; vale repetir na apresentação. |
| R3 | A base da engine foi **adaptada do projeto de referência** `cg-project3d-uece`. | O README já declara isso. Na apresentação, destaquem o que é próprio da equipe: Phong com spot, parser de MTL/texturas, níveis, fases, combate e personagem. |

---

## 5. Checklist final de entrega

- [ ] Merge de `develop` em `main` (E3)
- [ ] Repositório público (E4)
- [ ] Link dos slides no README (E1)
- [ ] Link do vídeo no README (E2)
- [ ] Corrigir os trechos desatualizados do README (D1–D3, D5)
- [ ] Créditos dos modelos e sons (D4)
- [x] Código-fonte completo e arquivos de execução
- [x] README com descrição do jogo
- [x] Tutorial de execução (servidor HTTP local)
- [x] Equipe em trio (Apolo Victor, Davi Jannsen, Gabriel Marques)
