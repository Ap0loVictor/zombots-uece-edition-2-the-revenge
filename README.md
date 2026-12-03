# ZOMBOTS — UECE Edition 2: The Revenge

[![Capa de ZOMBOTS — UECE Edition 2: The Revenge](assets/images/zombots-cover.webp)](https://www.youtube.com/watch?v=Ki6za7ybf6M)

**Um jogo de sobrevivência em primeira pessoa desenvolvido para a disciplina de Computação Gráfica da Universidade Estadual do Ceará (UECE).**

[**JOGAR ONLINE**](https://ap0lovictor.github.io/zombots-uece-edition-2-the-revenge/)

## Vídeo de demonstração

[Assistir ao vídeo no YouTube](https://www.youtube.com/watch?v=Ki6za7ybf6M)

---

## Sobre o projeto

Zombots — UECE Edition 2: The Revenge é um jogo 3D de sobrevivência em primeira pessoa, desenvolvido utilizando **WebGL puro e JavaScript**, sem bibliotecas gráficas de alto nível.

O projeto dá continuidade ao universo de Zombots, trazendo uma nova história, ambientada no campus da UECE. O jogador precisa explorar os ambientes, encontrar equipamentos e enfrentar diferentes tipos de inimigos para avançar pelas fases.

O cenário inclui áreas externas do campus e ambientes internos do NC2A, construídos a partir de uma representação própria do mapa.

## História

Após o mundo ser salvo por suas versões de um futuro paralelo, Apolo, Marques e Jannsen descobrem que ainda não é o fim.

Por trás de Mr. Black havia uma mente muito mais maligna, muito pior, que agora, com seu pupilo descontrolado fora de jogo, pode finalmente pôr seu real plano em ação.

Para derrotar essa nova ameaça, nossos heróis precisarão enfrentar zumbis, robôs e zombots, agora no presente e sem suas versões aprimoradas do futuro.

Será que eles conseguirão derrotá-lo?

**Só há um jeito de descobrir!**

---

## Funcionalidades

### Exploração e movimentação
- Câmera em primeira pessoa com projeção perspectiva.
- Movimentação em todas as direções, com caminhada, corrida e salto.
- Controle de visão pelo mouse.
- Sistema de colisão com paredes, obstáculos e inimigos.
- Cenário inspirado no campus da UECE, incluindo o interior do NC2A.

### Sistema de combate
- Três tipos de inimigos: zumbis, robôs e zombots.
- Inteligência de perseguição e combate por contato.
- Quatro armas de fogo: pistola, AKM, escopeta e sniper.
- Combate corpo a corpo com socos e katana.
- Sistema de vida, dano, invulnerabilidade temporária e derrota.
- Projéteis com detecção de impacto e bloqueio por obstáculos.

### Progressão
- Duas fases: NC2A e Campus.
- Primeira fase focada na eliminação dos inimigos dentro do NC2A.
- Segunda fase com ondas de inimigos distribuídas pelo campus.
- Coleta de armas e equipamentos pelo cenário.
- Sistema de munição limitada, recarga e coleta de pentes.

### Recursos gráficos e sonoros
- Iluminação baseada no modelo de reflexão de Phong.
- Lanterna dinâmica associada ao capacete do personagem.
- Modelos 3D carregados por arquivos OBJ.
- Materiais MTL e texturas.
- Objetos animados por transformações geométricas.
- Efeitos sonoros para armas e ataques corpo a corpo.
- Menu principal com configurações, história, controles e créditos.

---

## Tecnologias e implementação gráfica

O projeto foi desenvolvido seguindo os requisitos da disciplina de Computação Gráfica, utilizando tecnologias de baixo nível para a construção e renderização da cena 3D.

| Tecnologia | Aplicação |
|---|---|
| JavaScript (ES Modules) | Lógica do jogo e organização dos módulos |
| WebGL 1.0 | Renderização gráfica 3D |
| GLSL | Implementação dos shaders |
| HTML5 Canvas | Criação do contexto gráfico |
| OBJ / MTL | Geometria e materiais dos modelos 3D |
| JSON | Definição dos elementos e organização do cenário |
| Node.js | Execução dos testes automatizados |

### Requisitos gráficos implementados

| Requisito | Implementação |
|---|---|
| Projeção perspectiva | Matriz de projeção perspectiva na câmera |
| Câmera livre | Câmera em primeira pessoa com teclado e mouse |
| Iluminação Phong | Componentes ambiente, difusa e especular nos shaders |
| Fonte de luz móvel | Lanterna do capacete, que acompanha a orientação e a posição do jogador |
| Animações geométricas | Transformações aplicadas ao personagem, inimigos, armas e objetos |
| Texturização | Modelos OBJ com materiais MTL e texturas |
| Objetos com cores sólidas | Cenário, personagem, armas e elementos construídos diretamente no código |
| Leitor próprio de OBJ | Implementação de carregador de geometria e materiais OBJ/MTL |

A renderização da cena é realizada diretamente pela API WebGL, sem utilização de engines ou bibliotecas gráficas de alto nível.

---

## Como jogar

### Versão online

Acesse a versão publicada pelo GitHub Pages:

**[JOGAR ZOMBOTS — UECE EDITION 2](https://ap0lovictor.github.io/zombots-uece-edition-2-the-revenge/)**

Recomenda-se utilizar um navegador atualizado em computador, com suporte a WebGL, teclado e mouse.

### Executar localmente

É necessário ter Python instalado para iniciar um servidor HTTP local.

1. Clone o repositório:

```bash
git clone https://github.com/Ap0loVictor/zombots-uece-edition-2-the-revenge.git
```

2. Entre na pasta:

```bash
cd zombots-uece-edition-2-the-revenge
```

3. Inicie o servidor HTTP:

**Linux:**
```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

**Windows:**
```bash
python -m http.server 8000 --bind 127.0.0.1
```

4. Abra o endereço no navegador:

```text
http://127.0.0.1:8000
```

O jogo será carregado no menu principal. Selecione **Jogar** para iniciar a partida.

> Não abra o arquivo `index.html` diretamente pelo sistema de arquivos (`file://`). O projeto utiliza módulos JavaScript e carregamento de arquivos externos, que precisam de um servidor HTTP.

Não é necessário instalar dependências ou executar uma etapa de build para jogar.

---

## Controles

| Ação | Controle |
|---|---|
| Movimentar | `W`, `A`, `S`, `D` ou setas |
| Olhar ao redor | Mouse |
| Correr | `Shift` |
| Pular | `Espaço` |
| Interagir e coletar itens | `E` |
| Equipar pistola | `1` |
| Equipar AKM | `2` |
| Equipar escopeta | `3` |
| Equipar sniper | `4` |
| Alternar entre soco e katana | `Q` |
| Atacar corpo a corpo | Botão esquerdo do mouse ou `F` |
| Atirar | Botão esquerdo do mouse |
| Recarregar | `R` |
| Ativar/silenciar áudio | `M` |
| Pausar/retomar | `P` ou `Esc` |

**Observações:**
- As armas de fogo precisam ser encontradas e coletadas antes de serem utilizadas.
- A tecla `Q` alterna entre soco e katana.
- A tecla `F` permite executar um golpe corpo a corpo mesmo quando uma arma de fogo está equipada.
- O cursor é capturado durante a partida. Pressione `Esc` para liberá-lo e acessar o menu de pausa.

---

## Estrutura do projeto

O código está organizado em módulos, separando os recursos gráficos reutilizáveis da lógica específica do jogo.

```text
zombots-uece-edition-2-the-revenge/
│
├── index.html
├── main.js
├── package.json
│
├── src/
│   ├── engine/
│   │   ├── gl.js
│   │   ├── matrix.js
│   │   ├── shaders.js
│   │   ├── lighting.js
│   │   ├── mesh.js
│   │   ├── obj_loader.js
│   │   ├── input.js
│   │   ├── camera.js
│   │   ├── collision.js
│   │   └── audio.js
│   │
│   └── game/
│       ├── game_main.js
│       ├── player.js
│       ├── enemy.js
│       ├── combat.js
│       ├── weapons.js
│       ├── melee.js
│       ├── phases.js
│       ├── helmet.js
│       ├── pickups.js
│       ├── level.js
│       ├── menu.js
│       └── ...
│
├── assets/
│   ├── enemies/
│   ├── weapons/
│   ├── player/
│   ├── map/
│   └── audio/
│
└── tests/
```

**`src/engine/`** contém os componentes responsáveis pela renderização, matemática, iluminação, carregamento de modelos, câmera, entrada de comandos, colisões e áudio.

**`src/game/`** reúne a implementação do jogador, inimigos, combate, armas, fases, cenário, menu e demais sistemas específicos do jogo.

**`assets/`** armazena os modelos 3D, materiais, texturas, dados do cenário e efeitos sonoros.

**`tests/`** contém os testes automatizados dos sistemas do projeto.

---

## Testes

O projeto possui uma suíte de testes automatizados utilizando o módulo nativo `node:test`.

Para executá-los, é necessário ter Node.js instalado.

```bash
npm test
```

Os testes verificam aspectos como:

- Operações matemáticas e transformações geométricas.
- Movimentação e câmera.
- Colisões e limites do cenário.
- Carregamento de modelos OBJ e materiais MTL.
- Iluminação e configurações gráficas.
- Sistemas de combate, armas e munição.
- Comportamento dos inimigos e progressão das fases.
- Menu, configurações e áudio.

**Última verificação:** 150 testes aprovados, sem falhas.

---

## Equipe

Desenvolvido por:

- **Apolo Victor**
- **Davi Jannsen**
- **Gabriel Marques**

**Disciplina:** Computação Gráfica  
**Instituição:** Universidade Estadual do Ceará (UECE)

---

## Créditos

Projeto desenvolvido para fins acadêmicos, como continuação do universo Zombots.

Os créditos dos modelos, texturas e demais recursos de terceiros devem ser consultados e identificados conforme suas respectivas licenças e fontes originais.
