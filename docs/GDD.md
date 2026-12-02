# ÚLTIMO DESTINO
### Capítulo 1: Descanse em Paz (Mais ou Menos)
**Game Design Document · v0.1**

> Uma funerária tão incompetente quanto rápida. Leve o defunto no rabecão a 200 km/h e depois carregue o caixão em dupla até a cova, sem a família perceber o desastre.

---

## 1. Visão geral

| Item | Definição |
|---|---|
| Gênero | Party game cooperativo de caos físico (direção arcade + carregar em dupla) |
| Jogadores | 2 a 4 online (2 obrigatórios no caixão; 3º e 4º com funções extras) |
| Plataforma alvo | PC (Steam) primeiro, consoles depois |
| Engine sugerida | Unity (física e netcode mais maduros) ou Godot 4 |
| Estilo visual | Low-poly com cores chapadas, sombras fortes, neblina para dar profundidade. Simples de produzir e imersivo pela velocidade |
| Tom | Humor macabro e pastelão, sem história séria. "Todo funeral é uma fase de corrida" |
| Duração de uma entrega | 3 a 6 minutos |

### Pilares
1. **Velocidade absurda:** o rabecão é rápido demais pra ser seguro. Dirigir já é engraçado sozinho.
2. **Coordenação que dá errado:** dois jogadores presos ao mesmo caixão. Quem puxa demais derruba o defunto.
3. **A família está olhando:** o objetivo não é só entregar, é entregar *parecendo profissional*.
4. **Cada entrega vira história:** o relatório final aponta culpados e destaca os melhores vexames.

---

## 2. Loop principal

```
FUNERÁRIA (hub) → escolher contrato → FASE 1: DIREÇÃO → FASE 2: CORTEJO EM DUPLA → RELATÓRIO → $$ → upgrades → próximo contrato
```

### Fase 1: Direção (o rabecão)
- Física arcade: aceleração forte, velocidade máxima altíssima, drift no freio de mão, **nitro**, rampas e saltos.
- O caixão vai **amarrado no teto** (ou no porta-malas aberto). Batidas, saltos e capotadas reduzem a **Integridade do Defunto**.
- Trânsito com IA: carros que você pode arremessar longe, ônibus, pedestres que pulam pra sair do caminho.
- **Funções dos outros jogadores no carro** (online):
  - **Motorista:** dirige.
  - **Segurador:** segura o caixão pela janela; se soltar numa curva, o caixão escorrega.
  - **Navegador:** é o único que vê o GPS e precisa narrar o caminho.
  - **Florista:** joga coroas de flores nos carros pra abrir caminho (é a "buzina").
- Se o caixão cair na rua, alguém precisa descer, buscar e recolocar. Isso rende caos garantido.

### Fase 2: Cortejo em dupla (inspiração de controle: carregar objeto em dois)
- Dois jogadores seguram o caixão, **um em cada ponta**. O caixão é uma ligação física entre eles.
- Se a distância entre os dois esticar ou encolher demais, aparece a **Tensão**. Com tensão por muito tempo, o caixão cai e o defunto rola pra fora.
- **Balanço:** curvas bruscas e trancos deixam o caixão balançando, e o braço do defunto escapa pela tampa.
- **Suspeita da Família:** balançar o caixão perto de parentes enche a barra. Se lotar, é **ESCÂNDALO** (multa enorme).
- Obstáculos: pontes estreitas, irrigadores giratórios, portas apertadas (é preciso entrar em fila), escadas, avó atravessando, padre distraído, cachorro que quer o osso.
- Jogadores 3 e 4 seguram o guarda-chuva, distraem a família (botão de "discurso emocionado") ou consertam o defunto.

### Relatório final
- Pagamento base menos multas: atraso, dano, suspeita, quedas.
- **Prêmios de vexame:** "Motorista do Ano (bateu 14 vezes)", "Mão Furada (soltou o caixão 3x)", "Defunto Mais Viajado (12 s no ar)".
- Nota da família (0 a 5 lírios).

---

## 3. Mapas / Contratos

Cada mapa tem uma rota de direção diferente e um cortejo com mecânica própria.

| Mapa | Direção | Cortejo | Mecânica única |
|---|---|---|---|
| **Cidade** (tutorial) | Avenidas com trânsito, rampas de obra | Cemitério municipal | Irrigador giratório, porta estreita, família enlutada |
| **Havaí (vulcão)** | Estrada de lava, saltos sobre fluxo | Subir a borda do vulcão | Chão de lava que esquenta o caixão; erupções que empurram |
| **Geleiras** | Gelo com pouca aderência, avalanches | Lago congelado | Escorregamento e gelo que racha se os dois ficarem juntos |
| **Submerso** | Rabecão anfíbio no fundo do mar | Cemitério de navios | Caixão boia (empuxo); correntezas; tubarão curioso |
| **Esgoto** | Túneis estreitos, lama, ratos gigantes | Cripta subterrânea | Escuridão (lanterna só na mão de um); canos que jorram |
| **Deserto** | Dunas, tempestade de areia | Pirâmide de faraó | Areia movediça; múmias que querem ajudar |
| **Arranha-céu** | Rampa de estacionamento em espiral | Enterro no topo, com helicóptero | Vento lateral; vigas estreitas |
| **Parque de diversões** | Montanha-russa como estrada | "Último desejo" do palhaço | Brinquedos girando; carrinhos bate-bate |
| **Espaço** (secreto) | Foguete-rabecão | Gravidade zero | Caixão flutua; os jogadores precisam se ancorar |

### Contratos especiais (modificadores)
- **Defunto VIP:** dano em dobro.
- **Viúva Desconfiada:** a suspeita sobe duas vezes mais rápido.
- **Velório Duplo:** dois caixões, quatro jogadores.
- **Gêmeos:** dois defuntos iguais, e vocês precisam entregar cada um na cova certa.
- **Último Desejo:** o defunto pediu fogos, mariachi, ou passar no drive-thru antes.

---

## 4. Progressão
- **Dinheiro:** upgrades no rabecão (nitro, pneus de gelo, flutuador, para-choque de aço) e na equipe (luvas aderentes, sapato antiderrapante).
- **Cosméticos:** ternos, chapéus, caixões temáticos (foguete, guitarra, hot-dog), buzinas.
- **Reputação da funerária:** desbloqueia novos mapas e contratos.
- **Ranking por mapa:** tempo + pagamento, com replay automático das piores batidas.

---

## 5. Controles (protótipo)

| Ação | Jogador 1 | Jogador 2 |
|---|---|---|
| Dirigir | WASD ou setas | (passageiro) |
| Nitro | Shift | |
| Freio de mão / drift | Espaço | |
| Andar com o caixão | WASD | Setas |
| Reiniciar | R | |

No jogo final cada jogador terá o seu próprio controle/PC (online) com câmera própria.

---

## 6. Multiplayer (técnico)
- **Online primeiro**, com host autoritativo (um jogador hospeda) usando Steam Networking ou Unity Netcode/Mirror/Fish-Net.
- **Chat de voz por proximidade**, que é essencial pro humor ("SEGURA A FRENTE!").
- A física do caixão roda no host, e os clientes fazem predição só do próprio boneco.
- Partida privada por código, com drop-in no hub.

---

## 7. Arte e áudio
- Low-poly, paleta própria por mapa, sem texturas complexas (cor por vértice ou paleta em textura 1D).
- Personagens: agentes funerários de terno preto com gravata da cor do jogador, sem rosto detalhado.
- Áudio: órgão de igreja remixado em versão rápida durante a direção, sons exagerados de impacto e um "ai" abafado do defunto quando o caixão bate.

---

## 8. Escopo e roadmap

| Etapa | Entrega |
|---|---|
| **0. Protótipo web (feito)** | Cidade com GPS em grafo, corrida online de até 4 duplas (Supabase Realtime), cortejo em dupla e relatório |
| 1. Vertical slice | Unity/Godot, online com 2 a 4 jogadores, mapa Cidade completo, voz por proximidade |
| 2. Alpha | 3 mapas (Cidade, Geleiras, Havaí), funções no carro, upgrades |
| 3. Beta / Early Access | 6 mapas, contratos especiais, cosméticos, ranking |
| 4. 1.0 | 9 mapas, modo Velório Duplo (4 jogadores no caixão), editor de rotas |

### Ideias extras para avaliar
- **Defunto ragdoll real:** ele sai do caixão e precisa ser recolocado à mão.
- **Modo "Ressuscitou":** o defunto acorda no meio do cortejo e tenta fugir.
- **Funerária rival:** outra equipe (PvP) disputa o mesmo enterro e pode roubar o caixão.
- **Foto de família:** no fim há uma foto automática que mostra o caos atrás de todos sorrindo, pronta pra compartilhar.
