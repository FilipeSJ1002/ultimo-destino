// Configuração pública do cliente.
// A chave "publishable" do Supabase foi feita para ficar no navegador:
// ela só dá acesso ao que as regras do projeto permitem (aqui, canais Realtime).
window.UD_CONFIG = {
  supabaseUrl: 'https://fyjifzkelyusntleotpv.supabase.co',
  supabaseKey: 'sb_publishable_NOwCDhoP8uO34FskYei7OA__yZMMNhY',
  // Frequência máxima de envio do estado de cada jogador (ms entre mensagens).
  sendIntervalMs: 100,
};
