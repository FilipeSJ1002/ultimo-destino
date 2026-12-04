# Último Destino

Party game cooperativo de entregas, jogado no navegador. Cada dupla dirige a própria van a toda velocidade por uma cidade sorteada e disputa contra bots ou contra outras duplas online.

## Modos de entrega

- **Manual:** siga o GPS até a casa do cliente e descarregue as encomendas a pé até a varanda. Caixa pequena vai na mão de um, caixa grande só com os dois, a frágil quebra se cair.
- **Expressa:** a van não para. Sete clientes ficam espalhados pela cidade, cada um com um alvo na calçada. Mire com o mouse e clique para arremessar a caixa com a van em movimento (`F` arremessa sozinho no alvo mais perto, com menos precisão). Quanto mais rápido, mais a mira espalha. Acabaram as caixas? Volte ao depósito para recarregar. O GPS sempre leva ao cliente mais perto que falta. Na dupla online, o motorista só dirige e o copiloto arremessa; jogando sozinho, você faz as duas coisas.

## Bots rivais

No jogo local dá para correr contra até 3 bots, em três níveis (Estagiário, Motoboy e Lenda do Asfalto). Eles seguem o grafo da cidade, pulam a ponte quebrada, fazem os loopings, esperam a ponte levadiça baixar e atropelam o trânsito. No Manual, descarregam no destino com um tempo que depende da dificuldade; na Expressa, arremessam nos alvos e às vezes erram. O placar aparece ao vivo no canto da tela e no comprovante, com bônus de pódio.

## Garagem

A van é personalizável: cor da lataria, das faixas e das rodas, item no teto (giroflex, sirene, alto-falantes, antena ou caixa gigante), aerofólio, adesivo (listras, chamas ou bolinhas) e buzina (`H`). A escolha fica salva no navegador; no online, os outros veem a sua van, e o copiloto anda na van do motorista.

## Som

Motor, buzina, arremessos, acertos, erros, batidas, nitro e água, gerados com Web Audio (sem arquivos). `M` liga e desliga.

## Cada partida é diferente

O mapa (16×16 quarteirões, 1,6 km de lado) é gerado a partir de uma semente sorteada no início de cada partida. São duas cidades vizinhas separadas por uma faixa de serra, rio e serra, com estradas na beira do rio. Só existem 4 travessias, em colunas sorteadas: uma **ponte**, uma **ponte levadiça**, um **vau** (passa por dentro do rio, devagar) e a **ponte quebrada** que só se atravessa pulando da rampa. Nas outras ruas, a serra tem túneis "proibido vans": o trânsito entra, a van não. O depósito fica numa cidade e o cliente sempre na outra, então toda entrega cruza o rio. Também mudam o cliente e o endereço, o morro com túnel, os loopings, as rampas, os parques e os becos. A ponte levadiça abre de tempos em tempos para os barcos passarem (dá para pular enquanto ela sobe). Há latas de nitro espalhadas pelas ruas, montanhas no horizonte e balões no céu. O trânsito não entra na faixa dos loopings. Pedestres atravessam na faixa quando o sinal fecha, e os carros esperam por eles; se a van chegar perto, eles pulam para sair da frente. Na Expressa, os 7 clientes se dividem entre as duas cidades (no máximo 4 de cada lado).

O quintal da entrega também é sorteado: sempre há água no caminho (riacho com ponte ou piscina) e mais 3 ou 4 obstáculos em ordem aleatória (irrigador giratório, portão estreito, cachorro, cortadores de grama robô, lama, labirinto de cerca viva). A quantidade de caixas grandes, pequenas e frágeis muda a cada entrega.

No online, a semente é o horário em que alguém clicou em **Começar corrida**, então todos na sala recebem a mesma cidade e o mesmo quintal.

## Como jogar

| | Local (mesmo teclado) | Online |
|---|---|---|
| Van | `W A S D` ou setas, `Shift` nitro, `Espaço` drift, `H` buzina | Motorista dirige, copiloto segura `Shift` pro nitro |
| Expressa | Mouse mira, clique arremessa, `F` arremessa sozinho | O copiloto mira e arremessa |
| Caixas | Jogador 1 `W A S D` + `E`, jogador 2 setas + `Enter` | Cada um anda com `W A S D` ou setas e pega com `E` |
| Outros | `R` reinicia (na entrega, volta pra van), `G` mostra o grafo do GPS, `M` som | |

### Corrida online
1. Em **Corrida online**, clique em **Criar sala**.
2. Mande o link (`…/#sala-xxxxx`) pros amigos.
3. Até 4 equipes de 2 escolhem as vagas no lobby. O modo (Manual ou Expressa) é escolhido no próprio lobby e vale para a sala toda; qualquer um pode clicar em **Começar corrida**.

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

A cidade vira um grafo: os vértices são os cruzamentos e as entradas dos becos, e as arestas são os trechos de rua. A cada cidade gerada, o jogo roda Dijkstra uma vez a partir de cada destino possível (a casa do cliente, os sete clientes da Expressa e o depósito). A rota de qualquer ponto sai projetando o carro na aresta mais próxima e seguindo o "próximo vértice" até o destino. Os bots usam as mesmas rotas, deslocadas para a mão certa da rua.

## Online

Não há servidor de jogo. Cada jogador simula a própria parte (o motorista simula a van, cada entregador simula o próprio boneco) e envia o estado cerca de 10 vezes por segundo pelo Supabase Realtime. Não há banco de dados: o projeto Supabase (compartilhado com outros sistemas) só repassa as mensagens, e cada jogo usa um prefixo próprio nos canais (`jogos:ultimo-destino:`). As caixas da dupla têm um número de versão: a versão maior vence, e no empate vale o jogador da vaga menor. Na Expressa, o copiloto envia as entregas feitas, as caixas restantes e os últimos arremessos (para o motorista ver as caixas voando). O trânsito, o cachorro e os outros obstáculos do quintal são simulados localmente em cada máquina.
