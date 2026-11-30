# zombots-uece-edition-2-the-revenge
Segundo trabalho acadêmico da disciplina de Computação Gráfica da UECE.

Protótipo minimalista em **primeira pessoa**, com WebGL puro e módulos JavaScript nativos. Inclui uma arena delimitada, colisões, movimentação pelo teclado, mouse look e um personagem low poly com corpo, botas e braços articulados nas armas de fogo e no melee.

## Para rodar
Linux: ```python3 -m http.server 8000 --bind 127.0.0.1```

Win: ```python -m http.server 8000 --bind 127.0.0.1```


## História

Após o mundo ser salvo por suas versões de um futuro paralelo, **Apolo**, **Marques** e **Jannsen** descobrem que não é o fim, por trás de Mr. Black havia uma mente muito mais maligna, muito pior e que agora com seu pupilo descontrolado fora de jogo, pode finalmente pôr seu real plano em ação, para derrotar essa nova ameaça, nossos heróis precisarão enfrentar **zumbis**, **robôs** e **zombots** agora no presente e sem suas versões aprimoradas do futuro, será que eles conseguirão derrotá-lo? - Só há um jeito de descobrir!

## Executar

Na raiz do projeto, inicie um servidor HTTP local:

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

Abra **http://127.0.0.1:8000** em um navegador desktop com WebGL, teclado e mouse. O jogo abre no **menu principal**, com o nome do jogo e o botão **Jogar** sobre o campus girando ao fundo. Clique em **Jogar** (ou pressione `Enter`) para capturar o cursor e começar. Não abra `index.html` diretamente por `file://`: os módulos JavaScript e o carregamento de OBJ/MTL/JSON precisam do servidor HTTP.

O campus é desenhado no menu com luz de "sol" fraca; ao jogar, a cena escurece e só a luz do capacete a ilumina. Não há dependências externas, CDN, instalação de pacotes ou etapa de build. Node.js é necessário apenas para executar os testes.

## Controles

| Ação | Controle |
| --- | --- |
| Mover para frente/trás e lateralmente | `WASD` ou setas |
| Olhar | Mouse |
| Correr | Segurar `Shift` enquanto se move |
| Pular | `Espaço` |
| Interagir (pegar capacete / armas) | `E` |
| Selecionar pistola / AKM / escopeta / sniper | `1` / `2` / `3` / `4` |
| Alternar e equipar soco / katana | `Q` |
| Executar golpe com o melee equipado | Botão esquerdo do mouse ou `F` |
| Golpe melee rápido com arma de fogo equipada | `F` |
| Ativar / silenciar áudio | `M` |
| Disparar (segure para rajada com AKM) | Botão esquerdo do mouse |
| Recarregar (reserva infinita) | `R` ou automaticamente ao esvaziar |
| Pausar / retomar | `P` |
| Liberar o cursor e pausar | `Esc` |
| Começar / retomar capturando o mouse | Botão **Jogar** (menu) / **Continuar** (pausa) |
| Navegar no menu | Mouse, `Tab`, `↑`/`↓`; `Esc` volta de uma aba |
| Ver o corpo e as pernas | Olhar para baixo |

Perder o foco da janela ou ocultar a aba pausa o jogo e limpa as entradas. A retomada preserva posição e orientação, sem reaplicar teclas antigas. O movimento é restrito ao plano XZ; olhar para cima não altera a altura do jogador.

## Arquitetura

A base foi adaptada das abstrações `Matrix4`, `Mesh`, `Shaders`, `OBJLoader`, `InputHandler` e `FPSCamera` do projeto de referência `cg-project3d-uece`. O ponto de entrada e a organização do cenário foram derivados de `game/game_main.js` dessa referência, sem importar combate, inimigos ou hordas.

`src/engine/` contém recursos reutilizáveis e não importa módulos de `game`. `src/game/` define o jogador, as regras de movimento e o nível. Os módulos usam `import`/`export` em vez de depender de classes globais e da ordem de múltiplas tags de script.

```text
zombots-uece-edition-2-the-revenge/
├── main.js                  # Ponto de entrada
├── index.html               # Canvas e interface mínima
├── package.json             # Módulos ES e comando de testes; sem dependências
├── src/
│   ├── engine/
│   │   ├── gl.js            # Contexto WebGL 1, profundidade e resolução
│   │   ├── matrix.js        # Transformações, perspectiva e matriz de normais
│   │   ├── shaders.js       # Phong por fragmento (ambiente + difusa + especular), luz spot móvel e textura
│   │   ├── lighting.js      # Objeto de iluminação, conversão de espaço e envio dos uniforms
│   │   ├── mesh.js          # Buffers, desenho e primitivas plano/cubo
│   │   ├── obj_loader.js    # Geometria OBJ e material difuso MTL
│   │   ├── input.js         # Teclado, mouse e Pointer Lock
│   │   ├── camera.js        # Orientação FPS e matrizes de visão/projeção
│   │   └── collision.js     # AABB, varredura por eixo e subdivisão de movimento
│   └── game/
│       ├── game_main.js     # Inicialização, estados, atualização e renderização
│       ├── player.js        # Posição, movimento, corpo, colisão e vínculo da câmera
│       ├── character_model.js # Corpo, braços e luvas facetados compartilhados
│       ├── enemy.js         # Perseguição, vida e colisão de zumbi, robô e Zombot
│       ├── combat.js        # Regras de contato, impactos e alcance melee
│       ├── phases.js        # Fases do jogo (NC2A, campus) e PhaseManager
│       ├── ammo_drops.js    # Regras de munição e pentes largados pelos inimigos
│       ├── helmet.js        # Capacete com lanterna: pickup, voo até a cabeça e luz móvel
│       ├── lighting.js      # Predefinições de iluminação (jogo escuro e menu)
│       └── level.js         # Geometria e colisores derivados dos dados do mapa
├── assets/
│   ├── player/
│   │   ├── cube.obj         # Cubo unitário, seis faces e doze triângulos
│   │   └── cube.mtl         # Material vermelho
│   └── map/
│       └── test_level.json # Campus: superfícies, prédios, árvores e spawn
└── tests/
    ├── prototype.test.js    # Movimento, câmera, colisões, matrizes e OBJ/MTL
    └── level.test.js        # Altura do chão, calçadas, spawn e validação do mapa
```

### Iluminação (modelo de Phong) e o capacete

O jogo é **bem escuro**: a luz ambiente é quase nula (`GAME_AMBIENT` em `src/game/lighting.js`) e a iluminação vem da lanterna do capacete.

**Shader (`src/engine/shaders.js`).** O fragment shader aplica Phong por fragmento:

```text
I = Ka·Ia  +  Σ [ Kd·(N·L) + Ks·(R·V)^n ] · atenuação · cone        R = reflect(-L, N)
```

- Ambiente (`u_ambient`), difusa (`N·L`) e **especular** (`R·V`, com `u_viewPos` e expoente `u_shininess`).
- Uma luz pontual/**spot** móvel (`u_lightPos`, `u_lightDir`, `u_lightCone`, `u_lightAtten`) e uma luz direcional opcional (`u_sunDir`, usada só no fundo do menu).
- Material por malha: `Mesh.specular` (Ks), `Mesh.shininess` (n) e `Mesh.emissive` (lente da lanterna e projéteis). Nos OBJ, Ks e Ns vêm do MTL.
- A luz é calculada no espaço dos vértices. Na passagem FPS (armas e braços, desenhados com `u_view = identidade`), `applyLighting(..., camera.getViewMatrix())` converte a luz para o espaço da câmera.

**Capacete (`src/game/helmet.js`).** O jogador começa no **2º andar do NC2A, na sala 015 (a primeira sala aberta)**, virado para um capacete jogado no chão. O capacete é construído à mão (cúpula, aba, lâmpada e lente emissiva).

| Estado | Luz | Comportamento |
| --- | --- | --- |
| No chão | Omni, fraca, com falhas (lâmpada instável) | Ilumina só os arredores; a lente brilha. Perto dele aparece `E · Pegar o capacete`. |
| Voando (0,55 s) | Interpolada | O capacete sobe em arco até a cabeça; posição, cone e intensidade da luz mudam suavemente. |
| Na cabeça | Spot de 13° (interno) a 36° (externo) | A luz fica 17 cm acima dos olhos, aponta para onde o jogador olha (inclusive para cima e para baixo) e se move junto com ele. |

A posição do capacete e o spawn ficam em `assets/map/test_level.json` (`helmet` e `spawn`). Para mudar de sala, edite esses valores (a sala precisa estar livre).

**Ajustes rápidos.** Escuridão: `GAME_AMBIENT`. Alcance da lanterna: `ATTENUATION` e `WORN_LIGHT.color` em `helmet.js`. Abertura do cone: `WORN_LIGHT.innerCos/outerCos`. As armas recebem um ambiente extra e metade da intensidade da luz (`VIEWMODEL_AMBIENT`, `VIEWMODEL_LIGHT_SCALE`) para continuarem legíveis.

### Requisitos do trabalho × onde estão

| Requisito | Onde |
| --- | --- |
| WebGL puro, sem bibliotecas gráficas | `src/engine/gl.js` (só `getContext`); nenhuma dependência |
| Câmera e projeção perspectiva | `src/engine/camera.js`, `Matrix4.perspective` |
| Phong com luz móvel | `src/engine/shaders.js`, `src/engine/lighting.js`, `src/game/helmet.js` |
| Objeto animado por transformações | inimigos (`enemy.js`), voo do capacete (`helmet.js`), braços e armas |
| Objeto com textura / com cor sólida | inimigos (PNG via `map_Kd`) / cenário, armas e capacete |
| Leitor próprio de OBJ | `src/engine/obj_loader.js` |
| Câmera livre e teclado/mouse | `src/game/player.js`, `src/engine/input.js` |

### Menu principal

Ao abrir o localhost, o jogo mostra o **menu principal** (título *ZOMBOTS — UECE Edition 2 · The Revenge*) sobre o campus, desenhado em WebGL por uma câmera em perspectiva que orbita lentamente. As opções, nesta ordem:

| Opção | O que faz |
| --- | --- |
| **Jogar** | Captura o mouse e começa a partida (fica desabilitado como *Carregando…* até os assets carregarem). |
| **Configurações** | Sensibilidade do mouse (25–300 %), campo de visão (60–110°), volume dos efeitos (0–100 %) e mostrar/ocultar as dicas de controles na tela. Valem na hora, ficam salvas no navegador (`localStorage`) e há o botão *Restaurar padrão*. |
| **Lore** | A história do jogo. |
| **Controles** | Todos os controles do jogador, agrupados em Movimento, Combate e Jogo. |
| **Créditos** | Apolo Victor, Davi Jannsen, Gabriel Marques e *Computação Gráfica - Uece*. |

Navegação: mouse, `Tab`, `↑`/`↓` entre botões e `Esc` para voltar de uma aba. O mesmo menu serve de **pausa** (`P` ou `Esc` durante o jogo): o botão principal vira **Continuar**, e as configurações e os controles ficam acessíveis sem sair da partida.

O menu respeita as restrições do trabalho: é HTML/CSS comum (sem Canvas 2D e sem bibliotecas) e nada nele desenha a cena. O fundo é o campus renderizado pelo WebGL com as matrizes da engine.

- `src/game/menu.js`: controlador do menu (abas, teclado, foco, ligação com as configurações).
- `src/game/menu_content.js`: textos de Controles, Lore e Créditos (dados puros; edite aqui para mudar o conteúdo).
- `src/game/settings.js`: limites, validação, persistência e conversão das configurações em valores da câmera.
- `src/game/menu_camera.js`: câmera em órbita usada de fundo no menu inicial.

### Jogador e câmera

O `Player` é responsável pela posição. A câmera controla apenas orientação e projeção; recebe a posição do jogador depois da resolução das colisões, com os olhos a **1,60 unidade** acima do chão. A sequência de atualização é:

1. Consumir os deltas do mouse e atualizar yaw/pitch.
2. Calcular a direção no plano XZ a partir do teclado e do yaw.
3. Normalizar diagonais e aplicar velocidade × tempo decorrido.
4. Resolver o deslocamento contra os colisores do nível.
5. Sincronizar a posição da câmera e renderizar o cenário e o corpo.

O pitch é limitado a ±89°. A velocidade normal é 3 unidades/s e a corrida, 5,5 unidades/s. O loop limita deltas de tempo a 50 ms para evitar saltos após interrupções; sob taxas inferiores a 20 FPS a simulação pode desacelerar.

O corpo usa peças facetadas fechadas: camisa verde, colete, cinto, calça, joelheiras e botas. A origem fica no chão; o corpo acompanha o yaw e aparece ao olhar para baixo. As pernas acompanham o deslocamento efetivo, parando quando o jogador fica bloqueado. A cabeça é omitida na malha FPS para não envolver a câmera. Existe somente a visão em primeira pessoa.

O colisor é independente da malha: uma AABB de aproximadamente **1,13 × 1,80 × 1,13**, desde o chão, mantida independente das proporções visuais e da animação. A varredura por eixo bloqueia paredes finas; subpassos e resolução separada permitem deslizar ao longo das paredes.

### Mapa

`assets/map/test_level.json` descreve o campus (100 × 100 unidades, centrado na origem, quatro paredes de 3 unidades). Há dois tipos de elemento:

- **Superfícies (`surfaces`)**: mato (o próprio `floorColor`), asfalto, calçada, estacionamento, ilha da rotatória e faixas pintadas. **Não colidem**; definem a *altura do chão* no ponto. O jogador acompanha essa altura e sobe o meio-fio (calçada = 0,15; asfalto = 0,03). O jogador sobe degraus de até `maxStep` (0,5) em `player.js`; algo mais alto que isso deve ser um obstáculo. O chão é consultado **na altura de quem anda** (`groundHeight(x, z, y)`), por isso andares empilhados funcionam.
- **Obstáculos (`obstacles`, `trees`, paredes)**: geram colisores AABB. Prédios usam `"rect": [x0, z0, x1, z1]` e `"height"`; árvores são `[x, z, escala]` (só o tronco colide, a copa fica acima dos olhos).

- **Prédios com interior (`buildings`)**: o NC2A é gerado a partir da planta do térreo (`assets/map/test_level.json`, chave `buildings`). Cada prédio tem `floors`, `floorHeight`, pisos/lajes/cobertura e uma lista de `walls`. Uma parede é `"line": [x0, z0, x1, z1]` (paralela a um eixo) com `doors`: `{ "at": posição, "width", "state": "open" | "closed" | "locked", "swing": ±1, "floors": [1, 2] }`. Portas abertas deixam um vão com a folha aberta; fechadas são um painel que colide; `locked` é um painel **azul** que colide até `Level.unlockDoors()` removê-lo. `"span": true` faz uma parede externa do chão ao teto. `slabHole` é o vão da laje do 2º andar (sobre a escada). Todos os andares repetem a mesma planta.
- **Escada do NC2A**: 12 degraus de 0,28 (`Degrau 1…12`, superfícies) subindo para leste na sala ESCADAS, com o guarda-corpo do 2º andar como obstáculo. Os degraus ficam abaixo de `maxStep`, então o jogador sobe andando ou correndo.

Formas: `"rect": [x0, z0, x1, z1]` ou `"circle": [cx, cz, raio]`. As cores e alturas ficam em `materials`; uma superfície com `"decal": true` (faixas) não altera a altura do chão. Onde duas superfícies se sobrepõem vale a mais alta, igual ao que aparece na tela. Para editar, altere o JSON e recarregue. O spawn atual está no 2º andar do NC2A (y = 3,55); mantenha-o livre, pois o `y` é ajustado ao chão automaticamente.
Paredes e obstáculos geram malhas e colisores a partir das mesmas dimensões. Para editar o nível, altere o JSON e recarregue a página. Mantenha dimensões positivas, obstáculos apoiados no chão e o spawn livre dentro da arena. O chão é a referência do salto: a gravidade traz o jogador de volta a Y = 0; não há suporte a plataformas.

### Inimigos do NC2A e a porta azul

O mapa define os inimigos na chave `enemies` de `assets/map/test_level.json`. Cada um é `{ "type": "zumbi" | "robo" | "zombot", "x", "y", "z" }`, em que `y` é o piso do andar (0,15 no térreo, 3,55 no 2º andar). O tipo é resolvido por `ENEMY_TYPES` em `src/game/enemy.js` (`createEnemy`). Nascem **9 inimigos, 3 de cada tipo**:

| Andar | Onde | Quantos |
| --- | --- | --- |
| 2º | Dentro das salas 011, 012 e 014 | 3 |
| 1º | Ponta sul e ponta norte do corredor (1 em cada) | 2 |
| 1º | Dentro das salas 011, 012, 013 e 016 | 4 |

Só use salas com porta `open` (o teste `nc2a_enemies.test.js` confere que todos conseguem sair para o corredor). Para mudar a quantidade ou a posição, edite a lista `enemies`; nada no código depende do número 9.

A saída do prédio (a **Entrada principal**, fachada leste) é uma porta `"state": "locked"`: um painel azul levemente luminoso que bloqueia o vão. Quando a fase 1 (`ClearBuildingPhase`) vê que não resta nenhum inimigo vivo, chama `Level.unlockDoors()`, que remove o painel e o colisor. Os 3 inimigos que ficavam soltos no campus foram removidos: com o jogador preso no prédio ele não os alcançaria, e a porta nunca abriria. Agora o campus é povoado pela fase 2.

### Fases

O jogo é uma sequência de **fases** definida em `STAGES` (`src/game/phases.js`). O `PhaseManager` cria a fase atual, chama `update` a cada frame e passa para a próxima quando `isComplete` for verdadeiro. O HUD mostra o objetivo no topo (`Fase 1/2 · ...`).

| Fase | Classe | Como funciona |
| --- | --- | --- |
| 1 · NC2A | `ClearBuildingPhase` | Cria os 9 inimigos de `enemies` no mapa. Matar todos abre a porta azul. A fase termina quando o jogador **sai do prédio**. |
| 2 · Campus | `WavePhase` | Gera **30 inimigos (10 de cada tipo, embaralhados)** aos poucos (1 a cada 2,5 s, no máximo 8 vivos), em pontos do grupo `spawnPoints.campus` do mapa que estejam a pelo menos 16 m do jogador. Eles perseguem o jogador. Termina quando os 30 foram gerados e mortos. |

Ajustes da fase 2 (`perType`, `maxAlive`, `interval`, `minDistance`) ficam na entrada dela em `STAGES`. Os pontos de nascimento ficam em `assets/map/test_level.json`, em `spawnPoints` (todos fora do NC2A e livres de colisão; o teste `phases.test.js` confere).

**Criar uma fase nova:** escreva uma classe com `enter(game)`, `update(dt, game)`, `isComplete(game)`, `objective(game)` e a propriedade `dropsAmmo`, registre-a em `PHASE_TYPES` e acrescente uma entrada em `STAGES`. Um novo grupo de pontos de spawn é só outra chave dentro de `spawnPoints`. Nada mais no jogo muda. Ao terminar a última fase, o HUD mostra "Todas as fases concluídas".

### Munição limitada

Antes a recarga era infinita. Agora existe uma **reserva de pentes** (`WeaponSystem.magazines`) compartilhada por todas as armas:

- Cada recarga (`R`, ou automática ao esvaziar) gasta **1 pente** e enche o pente da arma **equipada**. Para escolher onde usar, selecione a arma (`1`–`4`) e recarregue. O pente só é gasto quando a recarga termina; trocar de arma no meio cancela sem perder nada. Arma cheia não recarrega.
- O jogador começa com `startingMagazines` (2) pentes guardados.
- **A cada 15 inimigos mortos** nas fases com `dropsAmmo: true` (fases 1 e 2, contando juntas), o inimigo que completa o grupo solta um pente no chão. Ele gira, flutua e tem um facho dourado para ser visto no escuro. Basta passar por perto para pegar (`+1 pente de munição`).
- Soco e katana não gastam munição.

Os números ficam em `AMMO_RULES` (`src/game/ammo_drops.js`): `startingMagazines`, `killsPerDrop` e `pickupRadius`. Em `new WeaponSystem(...)` a reserva padrão é `Infinity`; é o `Game` que aplica o limite.

### Ajustar o personagem

`src/game/character_model.js` define a paleta, a geometria facetada e as proporções de `PlayerBody` e `FirstPersonArms`. As peças têm chanfros, tampas e normais por face. O corpo é desenhado no mundo e os braços na passagem FPS. Os buffers são reutilizados e liberados ao encerrar o jogo.

Cada arma em `src/game/weapons.js` tem duas pegadas (`grips`) em coordenadas do OBJ, com rotação da mão. O loader exclui os objetos `ArmModel` e `ArmModel.001` dos assets originais, mantendo a geometria das armas. Os braços compartilhados ligam ombro, cotovelo e punho às novas mãos. O soco e a katana usam a mesma roupa e luvas; a katana tem pegada com duas mãos que acompanha o corte.

Os arquivos `assets/player/cube.obj` e `cube.mtl` permanecem apenas como fixtures de teste do loader; não são mais carregados pelo jogo.

O carregador aceita índices positivos/negativos e triangula faces convexas. Se faltarem normais, calcula normais por triângulo. Lê `Kd` (cor), `Ks`/`Ns` (brilho especular e expoente de Phong, com `Ns` limitado a 128), `map_Kd` (textura PNG, uma por modelo) e os UVs (`vt`). Animações não são carregadas.

## Verificação

Com Node.js 22 ou superior:

```bash
npm test
```

Não é necessário executar `npm install`. Os testes verificam velocidade em 30/60/144 FPS, diagonais, corrida, orientação, matrizes, bloqueio de paredes finas, deslizamento, cantos e a geometria/material dos assets reais.

Para conferir a integração no navegador:

1. Entre, movimente-se com WASD/setas e gire a câmera com o mouse.
2. Corra contra as quatro paredes e os dois blocos; teste também diagonais e cantos.
3. Olhe para cima/baixo e confira o tronco, as pernas e as botas; caminhe, pare e pule para conferir o acompanhamento do corpo.
4. Pause com P/Esc, retome e alterne de janela enquanto segura uma tecla; o movimento deve parar sem salto ao retornar.
5. Redimensione a janela e confira perspectiva, resolução e ausência de erros no console.

## Limites desta versão

O protótipo tem três tipos de inimigo (zumbi, robô e Zombot, modelos OBJ texturizados), 9 deles no NC2A. Eles perseguem o jogador e possuem colisores AABB contra o jogador, paredes, obstáculos e outros inimigos. Eles avançam até encostar no jogador para causar dano. Falhas de carregamento ou de WebGL são exibidas na tela; em caso de perda do contexto gráfico, recarregue a página.

### Vida e combate

Jogador e os três inimigos começam com **100 de vida**. A vida do jogador aparece no canto inferior esquerdo, com número e barra; abaixo de 30% a indicação fica vermelha. O contato entre as faces das hitboxes causa **15 de dano**, seguido de **1,2 s de invulnerabilidade**, compartilhado entre todos os inimigos. Durante a proteção, o corpo e as mãos/arma piscam e aparece uma borda vermelha discreta. Estar apenas perto de um inimigo não causa dano. A pausa congela a proteção e oculta o efeito.

| Ataque | Dano por acerto | Acertos para derrotar um inimigo de 100 HP |
| --- | --- | --- |
| Sniper | 120 | 1 |
| Escopeta (12) | 14 por projétil; até 112 com os 8 | 8 projéteis (um cartucho se todos acertarem) |
| AKM | 25 | 4 |
| Pistola | 20 | 5 |
| Soco | 35 | 3 |
| Katana | 60 | 2 |

O espalhamento reduz o dano efetivo da escopeta à distância: só os projéteis que acertam descontam vida. A sniper tem o maior dano por acerto e por disparo; a AKM compensa o dano menor com a cadência automática. Soco e katana oferecem dano alto ao custo de se aproximar: alcance de 1,3 e 2,1 unidades, respectivamente. A katana cobre um arco maior e pode atingir vários inimigos, uma vez por alvo em cada golpe. Não há durabilidade das armas: os valores acima são o dano que elas causam.

Tiros usam varredura do segmento percorrido contra as hitboxes, impedindo que atravessem paredes finas ou inimigos entre frames. Cada projétil para no primeiro corpo sólido, inclusive quando o cano visual atravessa uma parede muito próxima. Golpes só acertam durante a parte ativa da animação, à frente da câmera, respeitando alcance, altura e paredes. Inimigos atingidos ficam brevemente avermelhados; ao zerar a vida, desaparecem e deixam de bloquear ou causar dano. Ao morrer, o jogador vê a tela de derrota e pode usar **Jogar novamente**, que recarrega a página e reinicia a arena. Não há ondas ou progressão nesta etapa.

Verificação manual: deixe um inimigo encostar, confira a perda de 15 HP e tente permanecer em contato com dois deles durante a proteção. Pause enquanto pisca e retome. Teste cada arma contra um inimigo e através de uma parede; compare a escopeta de perto e de longe. Execute soco/katana de frente e de costas, e confira que um golpe não causa dano repetido durante a animação. Deixe a vida chegar a zero e reinicie pelo botão de derrota.


### Armas e projéteis

A referência atualizada `cg-project3d-uece/assets/` fornece quatro modelos, copiados com seus MTL para `assets/weapons/`: `armapistola.obj`, `arma.obj` (AKM), `armaescopeta.obj` e `armasniper.obj`. A esfera `esfera.obj` é o projétil. Os braços embutidos são excluídos no carregamento e substituídos pelo modelo compartilhado do personagem; os materiais de cores sólidas das armas são preservados.

`src/game/weapons.js` concentra o inventário e as transformações individuais de escala, posição e rotação. Todos apontam originalmente para +X e são girados para −Z. A boca de cada cano tem uma coordenada local própria, transformada para o mundo com a mesma matriz usada no desenho da arma e a orientação da câmera. Somente o slot selecionado é desenhado, em uma passagem FPS após o cenário; os projéteis respeitam a profundidade do mundo.

O personagem começa apenas com **as mãos e a katana**, com o soco equipado. As armas de fogo precisam ser recolhidas com `E` ao se aproximar: a **pistola fica na sala 015 do 2º andar, junto do capacete**, a escopeta no corredor do 2º andar, o sniper no patamar superior da escada e a AKM no corredor térreo do NC2A. Cada coleta equipa a arma, libera seu atalho e remove seu modelo do cenário. A interação escolhe o item mais próximo, sem atravessar paredes ou alcançar outro andar.

Os pontos ficam em `weaponPickups` no JSON do mapa; `y` indica o piso desejado. `src/game/pickups.js` desenha os modelos compartilhados e controla alcance e coleta.

As teclas 1–4 selecionam pistola, AKM, escopeta e sniper **somente após a coleta**. Os projéteis saem do cano em direção à mira a 40 unidades, viajando a 24 unidades/s. A escopeta lança **oito projéteis por cartucho**, espalhados em um cone de 6° em torno dessa direção; as demais armas lançam um projétil por tiro. A limpeza ocorre ao atingir um corpo sólido, após 3 segundos ou 60 unidades, com limite de 64 projéteis simultâneos e buffers compartilhados. A AKM dispara continuamente enquanto o botão esquerdo estiver pressionado; as outras armas exigem um clique por tiro.

| Arma | Munição por pente | Tempo de recarga | Intervalo entre tiros |
| --- | --- | --- | --- |
| Pistola | 12 | 1,4 s | 0,22 s |
| AKM | 30 | 2,2 s | 8/60 s |
| Escopeta | 8 | 2,6 s | 0,85 s |
| Sniper | 5 | 2,8 s | 1,2 s |

O contador minimalista no canto inferior direito mostra a munição atual em destaque, a capacidade do pente menor ao lado (por exemplo, `12 / 30` na AKM) e o nome da arma, sem caixa de fundo ou texto de reserva. Com pouca munição, os números ficam amarelos e aparece a dica `R · Recarregar`. Durante a recarga, uma barra fina acompanha o progresso, sem contagem de segundos. `R` recarrega um pente parcial; esvaziar o pente inicia a recarga automaticamente. A reserva continua infinita, sem coleta de munição. Durante a recarga não há tiros. Trocar de arma ou executar um golpe melee cancela a recarga, preservando a munição de cada arma; pausar congela o tempo restante. O contador fica oculto durante o melee e no menu.

A recarga reutiliza os modelos atuais: a arma inclina suavemente para baixo em 0,22 s, permanece abaixada e retorna nos últimos 0,28 s. As mãos acompanham a arma e os braços ajustam os cotovelos mantendo os ombros ligados ao corpo. A pose usa o mesmo relógio da recarga, congela na pausa e volta à posição padrão antes de liberar o disparo.

### Áudio

`src/engine/audio.js` usa pools limitados de elementos de áudio para os quatro sons de tiro e os dois sons de movimento melee. Cada disparo ou golpe usa o som da arma correspondente. Não há música nem passos. A tecla `M` silencia/reativa os sons, com indicação no HUD. Pausa, perda de foco e erros interrompem o áudio e limpam as entradas. Falhas de mídia ou bloqueios de autoplay não interrompem o jogo.

`assets/audio/soco.wav` e `katana.wav` são efeitos originais sintetizados de deslocamento de ar, com ressonância metálica na katana. Podem ser regenerados com `python3 scripts/generate_melee_audio.py`, sem dependências externas. Os arquivos prontos já acompanham o jogo.

O combate mantém os sons de disparos e golpes; ainda não há efeitos sonoros específicos de dano ou morte. Power-ups e vitória não fazem parte desta etapa.

Verificação manual: entre e confira que 1–4 não liberam armas antes da coleta. Recolha a pistola e o capacete com pressionamentos separados de E, explore o corredor e a escada para recolher as demais armas, alterne 1–4 e dispare olhando em diferentes direções e durante movimento/salto. Confira alinhamento dos canos, som correspondente, remoção dos projéteis, rajada da AKM ao segurar e interrupção ao soltar, `M`, pausa e retomada. Cliques no menu não devem disparar.

### Soco e katana

O slot melee começa no **soco**. `Q` alterna entre soco e katana e coloca a opção selecionada nas mãos; `1–4` voltam às armas de fogo já recolhidas, preservando a seleção melee. O HUD mostra qual golpe está selecionado.

O **botão esquerdo do mouse** executa um golpe quando soco ou katana estão equipados. `F` também executa um golpe por pressionamento: avanço do punho no soco (0,38 s) ou preparação e corte diagonal na katana (0,62 s). Também funciona como golpe rápido enquanto uma arma de fogo está equipada: ela fica oculta durante a animação e retorna ao terminar. Durante o melee não há disparos; segurar o mouse ou `F` não repete golpes. Trocar com `Q` durante uma animação seleciona o próximo golpe sem modificar o que já começou. Pausar cancela a animação e interrompe seu som.

`src/game/melee.js` controla seleção e tempo dos golpes; `src/game/melee_view.js` utiliza os braços e mãos de `character_model.js` e constrói a katana com guarda, cabo e lâmina curva facetada. As malhas usam cores sólidas, iluminação e a mesma passagem FPS das armas de fogo. Os buffers são compartilhados entre quadros e liberados com o restante das armas.

| Ação                       | Tecla           |
| -------------------------- | --------------- |
| Mover                      | `←` `↑` `→` `↓` |
| Ataque / Atirar            | `X`             |
| Correr                     | `Shift`      |
| Pausar / despausar         | `P`             |
| Voltar ao menu             | `ESC`           |

Verificação manual: recolha a pistola e pressione `F` com ela, depois `Q` e clique esquerdo para a katana, e `Q` e clique esquerdo para o soco. Confira os modelos em repouso, os dois movimentos e sons; volte para 1–4 e teste o golpe rápido. Experimente `M`, pausa/perda de foco durante o golpe e retomada. Confira que manter o mouse ou `F` pressionado não repete golpes e que clicar durante o melee não cria projéteis. Dispare com cada arma até esvaziar o pente, confira a recarga automática e teste `R` com um pente parcial; troque de arma durante a recarga e verifique a preservação da munição. Na escopeta, observe o espalhamento ao disparar em diferentes direções.