# Game of Life em JavaScript e WebGL 2

Simulação interativa do autômato celular de Conway. A evolução das células e a renderização acontecem na GPU, usando dois buffers alternados para que cada geração leia apenas o estado anterior.

O visor usa um canvas de 80 × 50 pixels: cada célula ocupa exatamente um pixel, ampliado no navegador sem suavização. Linhas guia marcam as células. A interface tem tema escuro inspirado em um Tamagotchi, com tela LCD monocromática.

## Executar

Requer Node.js 18 ou superior e um navegador com WebGL 2. Não há dependências para instalar.

```sh
npm start
```

Abra <http://127.0.0.1:8000>.

## Controles

- **Iniciar/Pausar**: executa ou interrompe a simulação.
- **Passo**: calcula uma geração.
- **Aleatório**: cria um novo estado inicial.
- **Limpar**: apaga todas as células.
- **Velocidade**: ajusta de 1 a 30 gerações por segundo.
- **Clique e arraste**: desenha células vivas ou apaga células, conforme o estado da primeira célula tocada.
- **Mover**: muda o arraste para deslocar a visualização ampliada. Clique em **Desenhar** para voltar ao desenho. O botão direito ou do meio do mouse também desloca.
- **− / +** ou **roda do mouse**: altera o zoom de 1× a 4×; a roda mantém a célula sob o ponteiro na mesma posição.
- **Espaço**: iniciar ou pausar; **N**: avançar uma geração.
- **Demonstrações prontas**: escolha uma categoria e um padrão, depois clique em **Carregar**. O padrão substitui o estado atual, reinicia a contagem e pausa a simulação.

## Padrões incluídos

| Categoria | Exemplos |
| --- | --- |
| Natureza morta | Bloco, colmeia, pão, barco |
| Osciladores | Pisca-pisca, sapo, farol, pulsar |
| Nave espacial | Glider, nave leve (LWSS) |
| Canhão | Canhão de Gosper |
| Matusalém | R-pentominó, Acorn, Diehard |

O [RLE do canhão de Gosper](https://github.com/mzfy/golly/blob/master/Guns/Gosper%20Glider%20Gun.rle) foi conferido com o arquivo da coleção de padrões Golly.

## Regras

Cada célula considera os oito vizinhos. Uma célula morta nasce com exatamente três vizinhos vivos. Uma célula viva sobrevive com dois ou três vizinhos vivos; nos demais casos, morre. A grade é toroidal: as bordas opostas se conectam.
