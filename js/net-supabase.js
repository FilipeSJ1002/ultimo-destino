// Salas online usando Supabase Realtime.
//
// Expõe window.UD_ROOM com a mesma interface que o jogo usa:
//   const room = await UD_ROOM.join('sala-abc12')
//   room.presence({ campo: valor })   -> mescla no meu estado e envia aos outros
//   room.peers()                      -> [{ peer, presence, isMe, sameTab }, ...] (eu incluso)
//   room.onPeers(fn)                  -> chamado quando alguém muda, entra ou sai
//   room.leave()
//
// Estado de cada jogador vai por "broadcast" (rápido, sem banco de dados).
// "presence" do Supabase é usado só para saber quem saiu da sala.
(function () {
  const cfg = window.UD_CONFIG;
  if (!window.supabase || !cfg || !cfg.supabaseUrl || !cfg.supabaseKey) {
    window.UD_ROOM = null;
    return;
  }

  const client = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    realtime: { params: { eventsPerSecond: 20 } },
  });
  const SEND_MS = cfg.sendIntervalMs || 100;
  const PREFIX = cfg.channelPrefix || 'jogos:ultimo-destino:';
  const STALE_MS = 8000;
  const HEARTBEAT_MS = 1500;

  function randomId() {
    const a = new Uint8Array(8);
    crypto.getRandomValues(a);
    return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
  }

  function join(name) {
    return new Promise((resolve, reject) => {
      const id = randomId();
      const channel = client.channel(PREFIX + name, {
        config: { broadcast: { self: false }, presence: { key: id } },
      });
      const peers = new Map(); // id -> { id, st, seen }
      const gone = new Set(); // quem já saiu: ignora mensagens atrasadas dessa pessoa
      const handlers = [];
      let mine = {};
      let lastSent = 0;
      let timer = null;
      let settled = false;
      let left = false;

      const list = () => [
        { peer: id, presence: mine, isMe: true, sameTab: true },
        ...[...peers.values()].map((p) => ({ peer: p.id, presence: p.st, isMe: false, sameTab: false })),
      ];
      const fire = () => {
        const snapshot = list();
        for (const h of handlers) {
          try { h({ peers: snapshot, joined: [], left: [], updated: [] }); } catch (e) { console.error(e); }
        }
      };
      const send = () => {
        timer = null;
        if (left) return;
        lastSent = Date.now();
        channel.send({ type: 'broadcast', event: 'st', payload: { id, st: mine } });
      };
      const schedule = () => {
        if (timer || left) return;
        timer = setTimeout(send, Math.max(0, SEND_MS - (Date.now() - lastSent)));
      };

      channel.on('broadcast', { event: 'st' }, ({ payload }) => {
        if (!payload || typeof payload.id !== 'string' || payload.id === id || gone.has(payload.id)) return;
        const p = peers.get(payload.id) || { id: payload.id };
        p.st = payload.st && typeof payload.st === 'object' ? payload.st : {};
        p.seen = Date.now();
        peers.set(payload.id, p);
        fire();
      });
      // Quem chega pede o estado atual de todos.
      channel.on('broadcast', { event: 'hi' }, ({ payload }) => {
        if (payload && payload.id !== id) schedule();
      });
      const drop = (key) => {
        gone.add(key);
        if (peers.delete(key)) fire();
      };
      channel.on('broadcast', { event: 'bye' }, ({ payload }) => { if (payload && payload.id !== id) drop(payload.id); });
      channel.on('presence', { event: 'leave' }, ({ key }) => drop(key));

      // Reenvia o estado de tempos em tempos e remove quem sumiu sem avisar.
      const heartbeat = setInterval(() => {
        if (Date.now() - lastSent > HEARTBEAT_MS) schedule();
        let changed = false;
        for (const [k, p] of peers) {
          if (Date.now() - p.seen > STALE_MS) { peers.delete(k); changed = true; }
        }
        if (changed) fire();
      }, 1000);

      const room = {
        name,
        peers: list,
        connected: () => !left,
        onPeers(h) {
          handlers.push(h);
          setTimeout(fire, 0);
          return () => { const i = handlers.indexOf(h); if (i >= 0) handlers.splice(i, 1); };
        },
        presence(patch) {
          const next = { ...mine };
          for (const k in patch) {
            if (patch[k] === null) delete next[k];
            else next[k] = patch[k];
          }
          mine = next;
          schedule();
          return Promise.resolve();
        },
        async leave() {
          if (left) return;
          left = true;
          clearInterval(heartbeat);
          if (timer) clearTimeout(timer);
          try { await channel.send({ type: 'broadcast', event: 'bye', payload: { id } }); } catch (e) { /* ignora */ }
          try { await channel.untrack(); } catch (e) { /* ignora */ }
          client.removeChannel(channel);
        },
      };

      channel.subscribe(async (status) => {
        if (status === 'SUBSCRIBED' && !settled) {
          settled = true;
          try { await channel.track({ id }); } catch (e) { /* presença é opcional */ }
          channel.send({ type: 'broadcast', event: 'hi', payload: { id } });
          resolve(room);
        } else if ((status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') && !settled) {
          settled = true;
          clearInterval(heartbeat);
          client.removeChannel(channel);
          reject({ code: status === 'TIMED_OUT' ? 'timeout' : 'upstream_error' });
        }
      });
    });
  }

  window.UD_ROOM = { join };
})();
