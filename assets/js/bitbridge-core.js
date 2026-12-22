/* JavaScript PORT of the C algorithms in /src (browser cannot run the C directly without WebAssembly).
   Behaviour is checked against the native C program by scripts/compare_c_js.js. */
(function (root) {
'use strict';
const BB = {};
const HDR = 6, FLAG = 0x7E, ESC = 0x7D;
BB.strBytes = s => Array.from(new TextEncoder().encode(s));
BB.crc8 = d => { let c = 0; for (const x of d) { c ^= x; for (let b = 0; b < 8; b++) c = (c & 0x80) ? ((c << 1) ^ 0x07) & 0xFF : (c << 1) & 0xFF; } return c; };
BB.crc16 = d => { let c = 0xFFFF; for (const x of d) { c ^= x << 8; for (let b = 0; b < 8; b++) c = (c & 0x8000) ? ((c << 1) ^ 0x1021) & 0xFFFF : (c << 1) & 0xFFFF; } return c; };
const ones = d => d.reduce((a, x) => { for (let b = 0; b < 8; b++) a += (x >> b) & 1; return a; }, 0);
BB.parityBit = (d, odd) => { const o = ones(d) % 2; return odd ? (o ? 0 : 1) : o; };
BB.parityOk = (d, p, odd) => { const t = (ones(d) + p) % 2; return odd ? t === 1 : t === 0; };
const fold = s => { while (s >>> 16) s = (s & 0xFFFF) + (s >>> 16); return s; };
BB.inetSum = d => { let s = 0; for (let i = 0; i < d.length; i += 2) s += (d[i] << 8) | (i + 1 < d.length ? d[i + 1] : 0); return fold(s); };
BB.inetChecksum = d => (~BB.inetSum(d)) & 0xFFFF;
BB.inetVerify = (d, cs) => fold(BB.inetSum(d) + cs) === 0xFFFF;

BB.crcBits = (data, gen) => {
  if (!/^[01]+$/.test(data)) return { err: 'Data must be a non-empty bit string (0/1).' };
  if (!/^1[01]+$/.test(gen)) return { err: 'Generator must start with 1 and have at least 2 bits.' };
  if (data.length + gen.length > 1024) return { err: 'Input too long (max 1024 bits).' };
  const g = gen.length, buf = (data + '0'.repeat(g - 1)).split(''), steps = [];
  for (let i = 0; i < data.length; i++) if (buf[i] === '1') {
    const before = buf.slice(i, i + g).join('');
    for (let j = 0; j < g; j++) buf[i + j] = buf[i + j] === gen[j] ? '0' : '1';
    steps.push({ i, before, after: buf.slice(i, i + g).join('') });
  }
  return { rem: buf.slice(data.length).join(''), steps };
};
BB.crcVerify = (cw, gen) => {
  const g = gen.length; if (cw.length < g) return false;
  const buf = cw.split('');
  for (let i = 0; i + g <= cw.length; i++) if (buf[i] === '1') for (let j = 0; j < g; j++) buf[i + j] = buf[i + j] === gen[j] ? '0' : '1';
  return buf.slice(cw.length - g + 1).every(c => c === '0');
};

/* Hamming(7,4): array index 0..6 = positions 1..7 = P1 P2 D1 P4 D2 D3 D4 */
BB.hamEncode = ([d1, d2, d3, d4]) => [d1 ^ d2 ^ d4, d1 ^ d3 ^ d4, d1, d2 ^ d3 ^ d4, d2, d3, d4];
BB.hamDecode = cw => {
  const a = cw.slice();
  const s1 = a[0] ^ a[2] ^ a[4] ^ a[6], s2 = a[1] ^ a[2] ^ a[5] ^ a[6], s4 = a[3] ^ a[4] ^ a[5] ^ a[6];
  const syn = s1 + 2 * s2 + 4 * s4;
  if (syn) a[syn - 1] ^= 1;
  return { syn, s1, s2, s4, fixed: a, data: [a[2], a[4], a[5], a[6]] };
};

BB.bitStuff = s => { let o = '', n = 0; for (const c of s) { o += c; if (c === '1') { if (++n === 5) { o += '0'; n = 0; } } else n = 0; } return o; };
BB.bitUnstuff = s => { let o = '', n = 0; for (const c of s) { if (n === 5) { if (c !== '0') return null; n = 0; continue; } o += c; n = c === '1' ? n + 1 : 0; } return o; };
BB.byteStuff = b => { const o = []; for (const x of b) { if (x === FLAG || x === ESC) o.push(ESC); o.push(x); } return o; };
BB.byteUnstuff = b => { const o = []; for (let i = 0; i < b.length; i++) { if (b[i] === ESC && ++i >= b.length) return null; o.push(b[i]); } return o; };

/* ARQ: identical model and RNG draw order as src/protocols.c */
BB.rng = seed => { let s = (seed >>> 0) || 2463534242; return () => { s = (s ^ (s << 13)) >>> 0; s = (s ^ (s >>> 17)) >>> 0; s = (s ^ (s << 5)) >>> 0; return s / 4294967296; }; };
BB.arqValid = c => c.frames >= 1 && c.frames <= 1000 && c.payload >= 1 && c.payload <= 1500 && c.window >= 1 && c.window <= 64 &&
  c.loss >= 0 && c.loss <= 1 && c.ackLoss >= 0 && c.ackLoss <= 1 && c.delay >= 0 && c.delay <= 10000 && c.maxRetx >= 0 && c.maxRetx <= 100 &&
  [c.frames, c.payload, c.window, c.delay, c.maxRetx].every(Number.isInteger);
BB.arq = (proto, c) => {
  if (!BB.arqValid(c)) return null;
  const R = { attempts: 0, delivered: 0, retx: 0, lost: 0, time: 0, failed: 0 }, rnd = BB.rng(c.seed), N = c.frames, to = 2 * c.delay + 2;
  const tries = new Array(N).fill(0);
  if (proto === 'sw') {
    for (let f = 0; f < N; f++) {
      let t = 0, got = false, acked = false;
      while (t <= c.maxRetx) {
        t++; R.attempts++; if (t > 1) R.retx++; R.time += 1;
        if (rnd() < c.loss) { R.lost++; R.time += to; continue; }
        if (!got) { got = true; R.delivered++; }
        if (rnd() < c.ackLoss) { R.time += to; continue; }
        R.time += 2 * c.delay; acked = true; break;
      }
      if (!acked) break;
    }
  } else if (proto === 'gbn') {
    let base = 0, rcv = 0;
    while (base < N) {
      const end = Math.min(base + c.window, N); let last = -1, sent = 0;
      for (let i = base; i < end; i++) {
        sent++; R.attempts++; if (tries[i] > 0) R.retx++; tries[i]++;
        if (rnd() < c.loss) { R.lost++; continue; }
        if (i > rcv) continue;
        if (i === rcv) { rcv++; R.delivered++; }
        if (rnd() >= c.ackLoss && i > last) last = i;
      }
      const nb = last >= base ? last + 1 : base;
      R.time += sent + (nb === end ? 2 * c.delay : to);
      if (nb === base && tries[base] > c.maxRetx) break;
      base = nb;
    }
  } else {
    const acked = new Array(N).fill(false), rcvd = new Array(N).fill(false); let base = 0;
    while (base < N) {
      const end = Math.min(base + c.window, N); let sent = 0, allok = true, giveup = false;
      for (let i = base; i < end; i++) {
        if (acked[i]) continue;
        sent++; R.attempts++; if (tries[i] > 0) R.retx++; tries[i]++;
        if (rnd() < c.loss) { R.lost++; allok = false; continue; }
        if (!rcvd[i]) { rcvd[i] = true; R.delivered++; }
        if (rnd() < c.ackLoss) { allok = false; continue; }
        acked[i] = true;
      }
      R.time += sent + (allok ? 2 * c.delay : to);
      while (base < N && acked[base]) base++;
      for (let i = base; i < end; i++) if (!acked[i] && tries[i] > c.maxRetx) giveup = true;
      if (giveup) break;
    }
  }
  R.failed = N - R.delivered;
  const fr = c.payload + HDR, orig = R.attempts - R.retx;
  R.throughput = R.time > 0 ? R.delivered * fr * 8 / R.time : 0;       // kbit/s (bits per ms)
  R.goodput = R.time > 0 ? R.delivered * c.payload * 8 / R.time : 0;   // kbit/s
  R.efficiency = R.attempts ? R.delivered * c.payload / (R.attempts * fr) : 0;
  R.retxRate = orig > 0 ? 100 * R.retx / orig : 0;
  R.lossRate = R.attempts ? 100 * R.lost / R.attempts : 0;
  return R;
};
BB.seqSpace = (p, w) => p === 'sw' ? 2 : p === 'gbn' ? w + 1 : 2 * w;

/* Congestion: same model as src/network.c, plus a per-ms queue trace for plotting */
BB.cong = c => {
  if (!(c.bw > 0 && c.bw <= 1e7 && c.pkt >= 1 && c.pkt <= 9000 && c.arr > 0 && c.arr <= 1e5 && c.buf >= 1 && c.buf <= 10000 && c.dur >= 1 && c.dur <= 60000)) return null;
  const R = { arrived: 0, served: 0, dropped: 0, maxQ: 0, trace: [] }; R.svc = c.bw * 1000 / (8 * c.pkt);
  const ra = c.arr / 1000, rs = R.svc / 1000; let aa = 0, sa = 0, q = 0, qs = 0;
  for (let t = 0; t < c.dur; t++) {
    aa += ra; while (aa >= 1) { aa -= 1; R.arrived++; if (q < c.buf) q++; else R.dropped++; }
    if (q > R.maxQ) R.maxQ = q;
    sa += rs; while (sa >= 1 && q > 0) { sa -= 1; q--; R.served++; }
    if (q === 0 && sa > 1) sa = 1;
    qs += q; R.trace.push(q);
  }
  R.finalQ = q; R.avgQ = qs / c.dur;
  const cap = R.svc * c.dur / 1000; R.util = cap > 0 ? Math.min(1, R.served / cap) : 0;
  R.dropPct = R.arrived ? 100 * R.dropped / R.arrived : 0;
  R.delay = R.served ? R.avgQ / (R.served / c.dur) : 0;
  return R;
};
if (typeof module !== 'undefined') module.exports = BB; else root.BB = BB;
})(this);
