import { ref } from 'vue';

import { AiAssistantService } from '../api/assistant';

export function useAiWs() {
  const conn = ref<null | WebSocket>(null);
  const status = ref<'closed' | 'connecting' | 'open' | 'reconnecting'>('closed');
  const handlers: Array<(frame: any) => void> = [];
  let timer: any = null;
  let pingTimer: any = null;
  let retry = 0;
  let manualClose = false;
  let wsUrlOverride = '';
  const activeStreams = new Map<string, { lastSeq: number }>();

  async function connect() {
    if (conn.value && (conn.value.readyState === 0 || conn.value.readyState === 1)) return;
    manualClose = false;
    status.value = conn.value ? 'reconnecting' : 'connecting';
    try {
      const res: any = await AiAssistantService.ticket();
      const ticket = res?.ticket;
      if (!ticket) throw new Error('no ticket');
      const proto = location.protocol === 'https:' ? 'wss://' : 'ws://';
      const base = wsUrlOverride || (location.port === '5500' ? `${proto}${location.hostname}:8888` : `${proto}${location.host}`);
      const ws = new WebSocket(`${base}${base.includes('/ws/ai') ? '' : '/ws/ai'}?ticket=${ticket}`);
      conn.value = ws;
      ws.addEventListener('open', () => {
        status.value = 'open';
        retry = 0;
        pingTimer = setInterval(() => { try { ws.send(JSON.stringify({ a: 'ping' })); } catch {} }, 25_000);
        for (const [sid, st] of activeStreams) {
          ws.send(JSON.stringify({ a: 'resume', stream_id: sid, last_seq: st.lastSeq }));
        }
      });
      ws.addEventListener('message', (ev) => {
        let frame: any;
        try { frame = JSON.parse(ev.data); } catch { return; }
        if (frame.e === 'pong') return;
        const sid = frame.stream_id;
        if (sid && typeof frame.seq === 'number') {
          const st = activeStreams.get(sid);
          if (st) st.lastSeq = Math.max(st.lastSeq, frame.seq);
          else if (frame.e === 'stream') activeStreams.set(sid, { lastSeq: frame.seq });
          if (frame.e === 'completed') activeStreams.delete(sid);
        }
        handlers.forEach((h) => h(frame));
      });
      ws.addEventListener('close', () => {
        clearInterval(pingTimer);
        if (manualClose) { status.value = 'closed'; return; }
        status.value = 'reconnecting';
        timer = setTimeout(connect, Math.min(30_000, 1000 * Math.pow(2, retry++)));
      });
      ws.addEventListener('error', () => {});
    } catch {
      status.value = 'reconnecting';
      timer = setTimeout(connect, Math.min(30_000, 1000 * Math.pow(2, retry++)));
    }
  }
  function close() { manualClose = true; clearTimeout(timer); clearInterval(pingTimer); conn.value?.close(); conn.value = null; status.value = 'closed'; }
  function onFrame(fn: (frame: any) => void) { handlers.push(fn); return () => { const i = handlers.indexOf(fn); if (i !== -1) handlers.splice(i, 1); }; }
  function trackStream(streamId: string, lastSeq = 0) { activeStreams.set(streamId, { lastSeq }); }
  function setWsUrl(url: string) { wsUrlOverride = url || ''; }
  return { conn, status, connect, close, onFrame, trackStream, setWsUrl };
}
