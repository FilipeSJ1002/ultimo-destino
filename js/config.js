// Configuração pública do cliente.
// O online usa só o Realtime (broadcast + presence) do projeto Supabase "Desaposta",
// compartilhado entre os jogos. Nada é gravado no banco.
// A chave "publishable" foi feita para ficar no navegador.
window.UD_CONFIG = {
  supabaseUrl: 'https://nlgkgsxxqpwsslqdgnzc.supabase.co',
  supabaseKey: 'sb_publishable_5XWEPsYENXLIOKwCe9DT2Q_9VF-HDjJ',
  // Prefixo dos canais: separa as salas deste jogo das de outros sistemas no mesmo projeto.
  channelPrefix: 'jogos:ultimo-destino:',
  // Frequência máxima de envio do estado de cada jogador (ms entre mensagens).
  sendIntervalMs: 100,
};
