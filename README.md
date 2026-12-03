# Último Destino

Party game cooperativo de entregas, jogado no navegador. Cada dupla dirige a própria van a toda velocidade pela cidade, seguindo o GPS, e depois descarrega as encomendas até a varanda do cliente antes das outras equipes. Caixa pequena vai na mão de um; caixa grande só com os dois; a frágil quebra se cair.

**Capítulo 1: Entrega Expressa**

## Cada partida é diferente

A cidade (10×10 quarteirões) é gerada a partir de uma semente sorteada no início de cada partida. Mudam o depósito, o cliente e o endereço, o rio que corta a cidade (com pontes e uma ponte quebrada para pular), o morro com túnel, os loopings, as rampas, os parques e os becos. Também há duas pontes levadiças que abrem de tempos em tempos para os barcos passarem (dá para pular enquanto ela sobe), latas de nitro espalhadas pelas ruas, montanhas no horizonte e balões no céu. O trânsito não entra na faixa dos loopings. Pedestres atravessam na faixa quando o sinal fecha, e os carros esperam por eles; se a van chegar perto, eles pulam para sair da frente. O depósito e o destino ficam longe um do outro, de preferência em lados opostos do rio.

O quintal da entrega também é sorteado: sempre há água no caminho (riacho com ponte ou piscina) e mais 3 ou 4 obstáculos em ordem aleatória (irrigador giratório, portão estreito, cachorro, cortadores de grama robô, lama, labirinto de cerca viva). A quantidade de caixas grandes, pequenas e frágeis muda a cada entrega.

No online, a semente é o horário em que alguém clicou em **Começar corrida**, então todos na sala recebem a mesma cidade e o mesmo quintal.

## Como jogar

| | Local (mesmo teclado) | Online |
|---|---|---|
| Van | `W A S D` ou setas, `Shift` nitro, `Espaço` drift | Motorista dirige, copiloto segura `Shift` pro nitro |
| Caixas | Jogador 1 `W A S D` + `E`, jogador 2 setas + `Enter` | Cada um anda com `W A S D` ou setas e pega com `E` |
| Outros | `R` reinicia (na entrega, volta pra van), `G` mostra o grafo do GPS | |

### Corrida online
1. Em **Corrida online**, clique em **Criar sala**.
2. Mande o link (`…/#sala-xxxxx`) pros amigos.
3. Até 4 equipes de 2 escolhem as vagas no lobby, e qualquer um pode clicar em **Começar corrida**.

## Estrutura

```
index.html            página e telas (menu, lobby, HUD, relatório)
css/style.css         visual
js/game.js            jogo: cidade, física da van, GPS em grafo, entrega das caixas, corrida
js/net-supabase.js    salas online (Supabase Realtime: broadcast + presence)
js/config.js          URL e chave pública do Supabase, prefixo dos canais
js/vendor/            Three.js r128 e supabase-js 2.45.4 (sem CDN)
docs/GDD.md           documento de design
```

O projeto é estático e não tem etapa de build. Para rodar localmente:

```bash
python3 -m http.server 8080
```

Depois é só abrir `http://localhost:8080`.

## GPS

A cidade vira um grafo: os vértices são os cruzamentos e as entradas dos becos, e as arestas são os trechos de rua. A cada cidade gerada, o jogo roda Dijkstra a partir da casa do cliente uma única vez. A rota de qualquer ponto sai projetando o carro na aresta mais próxima e seguindo o "próximo vértice" até o destino.

## Online

Não há servidor de jogo. Cada jogador simula a própria parte (o motorista simula a van, cada entregador simula o próprio boneco) e envia o estado cerca de 10 vezes por segundo pelo Supabase Realtime. Não há banco de dados: o projeto Supabase (compartilhado com outros sistemas) só repassa as mensagens, e cada jogo usa um prefixo próprio nos canais (`jogos:ultimo-destino:`). As caixas da dupla têm um número de versão: a versão maior vence, e no empate vale o jogador da vaga menor. O trânsito, o cachorro e os outros obstáculos do quintal são simulados localmente em cada máquina.
