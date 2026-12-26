"use client";
/** Carries messages to the other phone: through the server at first, and directly between the phones when that works. */
export class Line {
  private ws: WebSocket | null = null; private pc: RTCPeerConnection | null = null; private dc: RTCDataChannel | null = null; private closed = false; private tries = 0; private timer?: ReturnType<typeof setTimeout>;
  constructor(private game: string, private seat: number, private onText: (t: string) => void, private onOpen: () => void, private peerToPeer = true) { this.connect(); }
  get direct() { return this.dc?.readyState === "open"; }
  get open() { return this.direct || this.ws?.readyState === 1; }
  private connect() {
    if (this.closed) return;
    const base = process.env.NEXT_PUBLIC_RELAY_URL || `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/football/relay`;
    const ws = (this.ws = new WebSocket(`${base}?game=${this.game}&seat=${this.seat}`));
    ws.onmessage = (e) => { const t = String(e.data); if (t === "w") { this.tries = 0; this.onOpen(); } else if (t.startsWith("r|")) this.signal(JSON.parse(t.slice(2))); else { if (this.seat === 0 && t.startsWith("h|") && !this.direct && this.peerToPeer) this.offer(); this.onText(t); } };
    ws.onclose = (e) => { if (this.ws !== ws || this.closed || e.code === 4001) return; this.timer = setTimeout(() => this.connect(), Math.min(400 * 2 ** this.tries++, 5000)); };
  }
  send(text: string, reliable: boolean) {
    if (!reliable && this.direct) { try { this.dc!.send(text); return; } catch { /* fall back to the server */ } }
    if (this.ws?.readyState === 1) this.ws.send(text); else if (this.direct) this.dc!.send(text);
  }
  private peer() {
    this.pc?.close(); this.dc = null;
    const pc = (this.pc = new RTCPeerConnection({ iceServers: [{ urls: ["stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478"] }] }));
    pc.onicecandidate = (e) => { if (e.candidate) this.tell({ c: e.candidate.toJSON() }); };
    return pc;
  }
  private hold(dc: RTCDataChannel) { dc.onopen = () => { this.dc = dc; }; dc.onclose = () => { if (this.dc === dc) this.dc = null; }; dc.onmessage = (e) => this.onText(String(e.data)); }
  private tell(o: object) { if (this.ws?.readyState === 1) this.ws.send(`r|${JSON.stringify(o)}`); }
  private async offer() { if (typeof RTCPeerConnection === "undefined") return; try { const pc = this.peer(); this.hold(pc.createDataChannel("p", { ordered: false, maxRetransmits: 0 })); await pc.setLocalDescription(); this.tell({ d: pc.localDescription }); } catch { /* the server line still works */ } }
  private queue: RTCIceCandidateInit[] = [];
  private async signal(m: { d?: RTCSessionDescriptionInit; c?: RTCIceCandidateInit }) {
    if (typeof RTCPeerConnection === "undefined") return;
    try {
      if (m.d?.type === "offer") { const pc = this.peer(); pc.ondatachannel = (e) => this.hold(e.channel); await pc.setRemoteDescription(m.d); await pc.setLocalDescription(); this.tell({ d: pc.localDescription }); }
      else if (m.d) await this.pc?.setRemoteDescription(m.d);
      if (m.c) { if (this.pc?.remoteDescription) await this.pc.addIceCandidate(m.c); else this.queue.push(m.c); }
      if (m.d) for (const c of this.queue.splice(0)) await this.pc?.addIceCandidate(c);
    } catch { /* the server line still works */ }
  }
  close() { this.closed = true; clearTimeout(this.timer); this.ws?.close(); this.dc?.close(); this.pc?.close(); }
}
