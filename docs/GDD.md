# ÚLTIMO DESTINO
### Capítulo 1: Entrega Expressa
**Game Design Document · v0.4**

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
MANUAL:    DEPÓSITO → FASE 1: DIREÇÃO → FASE 2: DESCARREGAR → COMPROVANTE
EXPRESSA:  DEPÓSITO → circuito pelos 7 clientes arremessando caixas (recarga no depósito) → COMPROVANTE
```

Os dois modos são corridas: contra até 3 bots no local, ou contra até 4 duplas no online.

### Modo Expressa
- 7 clientes por cidade, sorteados com a mesma semente da partida, em calçadas longe uns dos outros e do depósito. Cada um quer 1 ou 2 caixas.
- Alvo na calçada (anel colorido + centro branco + feixe de luz + placa com o nome). Acertar o anel entrega; acertar o centro vale "na mosca".
- Mira com o mouse (retícula no chão e arco tracejado da trajetória), alcance de 50 m, recarga de 0,4 s entre arremessos. A dispersão cresce com a velocidade. `F` arremessa sozinho no alvo mais próximo com mais dispersão.
- A van sai com as caixas pedidas + 5 de sobra. Sem caixas, o GPS leva ao depósito (anel verde) para recarregar.
- GPS: sempre o cliente que falta com menor distância pelo grafo.
- Comprovante: R$ 220 por cliente, +60 por "na mosca", −25 por arremesso perdido, desconto por passar da meta de tempo (calculada pelo circuito guloso a partir do depósito), −60 por viagem extra ao depósito, bônus de pódio.
- Online: o motorista só dirige; o copiloto mira e arremessa. Sozinho, o mesmo jogador faz os dois.

### Bots
- Seguem as rotas do grafo com deslocamento para a mão certa, cada um numa faixa. Freiam antes das curvas, aceleram para pular a ponte quebrada, fazem os loopings, esperam a ponte levadiça e arremessam o trânsito longe.
- Níveis (Estagiário / Motoboy / Lenda do Asfalto): velocidade de cruzeiro 25/30/45 m/s, tempo de descarga no Manual 120/100/60 s, chance de errar o arremesso 45/35/10%.
- Na Expressa, cada bot tem um viés aleatório por cliente, então eles não fazem todos o mesmo trajeto.
- Placar ao vivo e pódio no comprovante (+400 / +200 / +100).

### Fase 1: Direção (a van)
- Física arcade: aceleração forte, velocidade máxima altíssima, drift no freio de mão, **nitro**, rampas e saltos.
- As caixas vão amarradas no teto e no baú. Batidas, saltos e capotadas reduzem a **Integridade da Carga**.
- Trânsito com semáforos, carros, ônibus e pedestres que atravessam na faixa (os carros esperam; a van leva um susto e perde um pouco de integridade se chegar perto).
- Mapa sorteado a cada partida (16×16 quarteirões): **duas cidades** separadas por serra + rio + serra, com estrada na beira do rio dos dois lados. Só 4 travessias: **ponte**, **ponte levadiça**, **vau** (atravessa a água devagar, espirrando) e **ponte quebrada** com rampa. Nas outras ruas a serra tem túneis "proibido vans" por onde só o trânsito passa. O cliente mora sempre na outra cidade. Também há **morro com túnel**, **loopings** que dão nitro (com a faixa interditada para o trânsito), a **ponte levadiça** abre para os barcos (dá para pular na subida), latas de nitro nas ruas, rampas, parques, becos, montanhas no horizonte e balões. Cair na água chama o guincho e custa integridade.
- Depósito e cliente também são sorteados, sempre em cidades diferentes. A meta de tempo vem do tamanho da rota.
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

## 2b. Modos além da entrega (Ilhas MF)

- **Corrida:** percurso gerado com a semente da partida: passeio aleatório pelas avenidas (prefere retas longas, mas vira), ou entrada na Rodovia MF por uma saída e saída na 1ª, 2ª ou 3ª saída seguinte, ou volta completa no anel. Na rodovia o traçado fica na pista da direita (o canteiro é muro). Checkpoints a cada ~260 m, bots seguem o traçado, pódio na Praça MF com os três primeiros.
- **Mundo aberto:** pontos turísticos para descobrir (salvos no navegador) e 5 bandeiras de corrida sorteadas.
- **Fuga da polícia:** estrelas de 1 a 5 definem quantidade, velocidade e alcance de visão das viaturas (e helicóptero a partir de 4). Linha de visão numa grade de ocupação de 8 m feita a partir dos prédios. Estados: perseguição → busca (vão até a última posição conhecida) → calmo (patrulha). Oficinas Pinte & Fuja trocam a aparência; com 2 ou mais diferenças da descrição a polícia só reconhece de muito perto. Saídas: pedágio do continente e porto, com barreiras policiais. Online: Vermelha/Dourada fogem, Azul/Verde caçam.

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
- **Garagem (feito):** cor da lataria, faixas e rodas, item no teto, aerofólio, adesivo e buzina, salvos no navegador e vistos pelos outros no online.
- **Cosméticos futuros:** uniformes, bonés.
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
| Mirar / arremessar (Expressa) | Mouse + clique, F automático | (copiloto online) |
| Buzina / som | H / M | |

---

## 6. Multiplayer (técnico)
- Sem servidor de jogo. Cada jogador simula a própria parte e envia o estado cerca de 10 vezes por segundo pelo Supabase Realtime (só mensagens, sem banco de dados).
- Caixas: cada jogador manda a tabela de caixas da dupla com um número de versão por caixa. Quem tiver a versão maior vence; empate vai pro jogador de vaga menor. Assim os dois veem a mesma caixa no mesmo estado.
- Corrida: até 4 duplas na mesma sala; as outras equipes aparecem como fantasmas (van, entregadores e caixas nas mãos).

---

## 7. Arte e áudio
- Low-poly, paleta própria por mapa, cor por vértice.
- Personagens arredondados, estilo boneco: cabeça grande, olhos com brilho, bochechas e sorriso. Entregadores com uniforme e boné da cor da equipe; pedestres com cores, cabelo e acessórios sorteados.
- Áudio procedural com Web Audio: motor que acompanha a velocidade, 4 buzinas, arremesso, acerto, na mosca, erro, batida, nitro, água e contagem regressiva. A fazer: trilha de rádio e latido do cachorro.

---

## 8. Escopo e roadmap

| Etapa | Entrega |
|---|---|
| **0. Protótipo web (feito)** | Cidade e quintal gerados a cada partida, GPS em grafo, corrida online de até 4 duplas, entrega com caixas pequenas, grandes e frágeis, comprovante |
| **0.5 (feito)** | Modo Expressa com arremesso, bots rivais com dificuldade, garagem, áudio |
| 1. Vertical slice | Trilha, encomendas especiais, entrega dupla |
| 2. Alpha | Geleiras e Havaí, upgrades, cosméticos |
| 3. Beta | 6 mapas, ranking, modo mudança (4 jogadores) |

### Ideias extras para avaliar
- **Assinatura do cliente:** minijogo de desenhar a assinatura no fim.
- **Transportadora rival:** outra equipe pode roubar caixas da sua pilha.
- **Foto da entrega:** foto automática do caos com a cliente sorrindo, pronta pra compartilhar.

## 2c. Passe de diversão (v4)
- **Polícia dinâmica:** as estrelas escolhidas no menu são só as iniciais. Uma perseguição longa, batidas em viaturas, trânsito atingido e bloqueios furados fazem as estrelas subirem; ficar fora da vista faz com que caiam. Com mais estrelas vêm mais viaturas (2/3/5/7/9) e viaturas mais rápidas; o helicóptero entra a partir de 4★ e os bloqueios na estrada a partir de 3★.
- **IA policial:** algumas viaturas perseguem e outras interceptam (vão para onde você estará). Na busca, varrem um raio crescente em torno do último ponto em que você foi visto. Sem pista sua, patrulham setores e guardam as saídas da cidade.
- **Rivais de corrida:** chegam à velocidade de topo do veículo e usam elástico: aceleram quando ficam para trás e aliviam quando estão na frente.
- **Corridas mais curtas:** circuito urbano de 2 a 3 km e trechos mistos menores; a volta completa no anel ficou mais rara.
- **Direção:** drift, quase-batida no trânsito e vácuo atrás dos rivais dão nitro. As batidas têm mais tremor e faíscas.
