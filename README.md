# Último Destino

Party game cooperativo de corrida funerária, jogado no navegador. Cada dupla dirige o próprio rabecão a toda velocidade pela cidade, seguindo o GPS, e depois carrega o caixão até a cova antes das outras equipes, sem derrubar o defunto e sem a família perceber.

**Capítulo 1: Descanse em Paz (mais ou menos)**

## Como jogar

| | Local (mesmo teclado) | Online |
|---|---|---|
| Rabecão | `W A S D` ou setas, `Shift` nitro, `Espaço` drift | Motorista dirige, copiloto segura `Shift` pro nitro |
| Caixão | Jogador 1 `W A S D`, jogador 2 setas | Cada um anda com `W A S D` ou setas |
| Outros | `R` reinicia, `G` mostra o grafo do GPS | |

### Corrida online
1. Em **Corrida online**, clique em **Criar sala**.
2. Mande o link (`…/#sala-xxxxx`) pros amigos.
3. Até 4 equipes de 2 escolhem as vagas no lobby, e qualquer um pode clicar em **Começar corrida**.

## Estrutura

```
index.html            página e telas (menu, lobby, HUD, relatório)
css/style.css         visual
js/game.js            jogo: cidade, física do rabecão, GPS em grafo, cortejo, corrida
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

A cidade vira um grafo: os vértices são os cruzamentos e as entradas dos becos, e as arestas são os trechos de rua. Ao carregar, o jogo roda Dijkstra a partir do cemitério uma única vez. A rota de qualquer ponto sai projetando o carro na aresta mais próxima e seguindo o "próximo vértice" até o destino.

## Online

Não há servidor de jogo. Cada jogador simula a própria parte (o motorista simula o rabecão, cada carregador simula o próprio boneco) e envia o estado cerca de 10 vezes por segundo pelo Supabase Realtime. Não há banco de dados: o projeto Supabase (compartilhado com outros sistemas) só repassa as mensagens, e cada jogo usa um prefixo próprio nos canais (`jogos:ultimo-destino:`). O trânsito é simulado localmente em cada máquina.
