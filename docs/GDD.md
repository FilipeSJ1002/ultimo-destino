# ÚLTIMO DESTINO
### Capítulo 1: Entrega Expressa
**Game Design Document · v0.3**

> A transportadora mais rápida e menos cuidadosa da cidade. Atravesse a cidade de van a 200 km/h e depois descarregue as encomendas em dupla até a porta do cliente, sem quebrar o que é frágil.

---

## 1. Visão geral

| Item | Definição |
|---|---|
| Gênero | Party game cooperativo de caos físico (direção arcade + carregar caixas em dupla) |
| Jogadores | 2 a 8 online (até 4 duplas na mesma corrida) |
| Plataforma alvo | Navegador hoje; PC (Steam) depois |
| Estilo visual | Low-poly com cores chapadas, sombras fortes, neblina para dar profundidade |
| Tom | Comédia pastelão leve, para jogar com qualquer pessoa |
| Duração de uma entrega | 3 a 6 minutos |

### Pilares
1. **Velocidade absurda:** a van é rápida demais pra ser segura. Dirigir já é engraçado sozinho.
2. **Coordenação que dá errado:** caixa grande só sai do lugar com os dois. Quem puxa demais derruba.
3. **O cliente está olhando:** não basta entregar, tem que entregar inteiro e rápido.
4. **Cada entrega vira história:** o comprovante final destaca os melhores vexames.

---

## 2. Loop principal

```
DEPÓSITO → pegar a rota → FASE 1: DIREÇÃO → FASE 2: DESCARREGAR → COMPROVANTE → R$ → upgrades → próxima entrega
```

### Fase 1: Direção (a van)
- Física arcade: aceleração forte, velocidade máxima altíssima, drift no freio de mão, **nitro**, rampas e saltos.
- As caixas vão amarradas no teto e no baú. Batidas, saltos e capotadas reduzem a **Integridade da Carga**.
- Trânsito com semáforos, carros, ônibus e pedestres que atravessam na faixa (os carros esperam; a van leva um susto e perde um pouco de integridade se chegar perto).
- Cidade sorteada a cada partida (10×10 quarteirões): rio com pontes e uma **ponte quebrada** que só se atravessa pulando, **morro com túnel**, **loopings** que dão nitro (com a faixa interditada para o trânsito), **pontes levadiças** que abrem para os barcos (dá para pular na subida), latas de nitro nas ruas, rampas, parques, becos, montanhas no horizonte e balões. Cair na água chama o guincho e custa integridade.
- Depósito e cliente também são sorteados e ficam longe um do outro. A meta de tempo vem do tamanho da rota.
- GPS em grafo: cruzamentos e becos são vértices, os trechos de rua são arestas, e a rota sai de um Dijkstra feito a partir do destino.
- Online: o motorista dirige e o copiloto controla o nitro.

### Fase 2: Descarregar (em dupla)
- As encomendas ficam na calçada, ao lado da van com as portas abertas.
- **Caixa pequena:** um jogador pega com `E` (ou `Enter`) e leva sozinho.
- **Caixa grande:** precisa dos dois, um em cada ponta, presos por uma ligação física. Esticar ou espremer demais por muito tempo derruba a caixa. Sozinho, dá pra arrastar devagar.
- **Caixa frágil:** se cair, quebra e conta como perdida.
- O quintal é sorteado: sempre há água no caminho (riacho com ponte estreita ou piscina com borda estreita; quem cai perde a caixa) e mais 3 ou 4 obstáculos em ordem aleatória: irrigador giratório, portão estreito (caixa grande passa de comprido), cachorro brincalhão, cortadores de grama robô, lama que atola e labirinto de cerca viva.
- Também mudam o número de caixas grandes (1 a 3), pequenas (3 a 5) e frágeis (1 ou 2), o cliente e a casa.
- Entrega concluída quando todas as caixas chegam na varanda (ou se perdem pelo caminho).

### Comprovante
- Frete base menos descontos: atraso na estrada, carga sacudida, demora pra descarregar, caixas derrubadas e perdidas. Mais a gorjeta, que depende da paciência do cliente.
- **Prêmios de vexame:** "Mãos de Manteiga", "Correio Fluvial", "O vaso era da avó dela", "Piloto de Fuga".
- Avaliação do cliente de 0 a 5 estrelas.

---

## 3. Mapas e endereços

Cada mapa tem uma rota de direção diferente e um quintal de entrega com mecânica própria.

| Mapa | Direção | Entrega | Mecânica única |
|---|---|---|---|
| **Cidade** (feito) | Gerada a cada partida: trânsito, becos, rio, ponte quebrada, túnel, loopings | Casa de um cliente sorteado | Quintal sorteado: água, irrigador, portão, cachorro, cortadores, lama, cerca viva |
| **Geleiras** | Gelo com pouca aderência, avalanches | Cabana no lago congelado | Escorregamento; gelo que racha se os dois ficarem juntos |
| **Havaí (vulcão)** | Estrada de lava, saltos sobre o fluxo | Observatório na borda | Chão quente: caixa de sorvete derrete se demorar |
| **Submerso** | Van anfíbia no fundo do mar | Base submarina | Caixas boiam; correntezas; polvo curioso |
| **Esgoto** | Túneis estreitos, lama | Laboratório secreto | Escuridão (lanterna na mão de um só); canos que jorram |
| **Arranha-céu** | Rampa de estacionamento em espiral | Cobertura | Vento lateral; vigas estreitas; elevador de carga |
| **Parque de diversões** | Montanha-russa como estrada | Barraca de prêmios | Brinquedos girando; carrinhos bate-bate |

### Encomendas especiais (modificadores)
- **Mudança:** sofá, geladeira e piano (caixas enormes que pedem 2 duplas).
- **Bolo de casamento:** frágil e a cliente está com pressa.
- **Animal vivo:** a caixa se mexe sozinha.
- **Endereço errado:** no meio da corrida o GPS muda o destino.
- **Entrega dupla:** dois endereços na mesma rota.

---

## 4. Progressão
- **Dinheiro:** upgrades na van (nitro, pneus de gelo, flutuador, para-choque reforçado) e na equipe (luvas aderentes, carrinho de mão).
- **Cosméticos:** uniformes, bonés, pinturas da van, buzinas.
- **Reputação da transportadora:** desbloqueia novos mapas e encomendas.
- **Ranking por mapa:** tempo + pagamento.

---

## 5. Controles (protótipo)

| Ação | Jogador 1 | Jogador 2 |
|---|---|---|
| Dirigir | WASD ou setas | (copiloto) |
| Nitro | Shift | Shift (online) |
| Freio de mão / drift | Espaço | |
| Andar na entrega | WASD | Setas |
| Pegar / soltar caixa | E | Enter |
| Reiniciar / voltar pra van | R | R |

---

## 6. Multiplayer (técnico)
- Sem servidor de jogo. Cada jogador simula a própria parte e envia o estado cerca de 10 vezes por segundo pelo Supabase Realtime (só mensagens, sem banco de dados).
- Caixas: cada jogador manda a tabela de caixas da dupla com um número de versão por caixa. Quem tiver a versão maior vence; empate vai pro jogador de vaga menor. Assim os dois veem a mesma caixa no mesmo estado.
- Corrida: até 4 duplas na mesma sala; as outras equipes aparecem como fantasmas (van, entregadores e caixas nas mãos).

---

## 7. Arte e áudio
- Low-poly, paleta própria por mapa, cor por vértice.
- Personagens arredondados, estilo boneco: cabeça grande, olhos com brilho, bochechas e sorriso. Entregadores com uniforme e boné da cor da equipe; pedestres com cores, cabelo e acessórios sorteados.
- Áudio (a fazer): trilha animada de rádio de van, buzinas, latido do cachorro, barulho de papelão batendo no chão.

---

## 8. Escopo e roadmap

| Etapa | Entrega |
|---|---|
| **0. Protótipo web (feito)** | Cidade e quintal gerados a cada partida, GPS em grafo, corrida online de até 4 duplas, entrega com caixas pequenas, grandes e frágeis, comprovante |
| 1. Vertical slice | Áudio, encomendas especiais, entrega dupla |
| 2. Alpha | Geleiras e Havaí, upgrades, cosméticos |
| 3. Beta | 6 mapas, ranking, modo mudança (4 jogadores) |

### Ideias extras para avaliar
- **Assinatura do cliente:** minijogo de desenhar a assinatura no fim.
- **Transportadora rival:** outra equipe pode roubar caixas da sua pilha.
- **Foto da entrega:** foto automática do caos com a cliente sorrindo, pronta pra compartilhar.
