(function () {
'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const hex = (v, w) => '0x' + v.toString(16).toUpperCase().padStart(w, '0');
const bin8 = b => b.toString(2).padStart(8, '0');
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const TABS = [['home', 'Dashboard'], ['detect', 'Error Detection'], ['hamming', 'Error Correction'], ['framing', 'Framing'], ['arq', 'ARQ Protocols'], ['cong', 'Congestion'], ['learn', 'Learning Center']];
function show(id) { document.querySelectorAll('main section').forEach(s => s.hidden = s.id !== id); document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.t === id)); location.hash = id; }
$('nav').innerHTML = TABS.map(t => `<button data-t="${t[0]}">${t[1]}</button>`).join('');
$('nav').onclick = e => e.target.dataset.t && show(e.target.dataset.t);

/* ---------- Dashboard ---------- */
const DESC = { detect: 'Parity, checksum and CRC with bit-flip injection.', hamming: 'Hamming(7,4) syndrome and single-bit correction.', framing: 'Bit stuffing and byte stuffing with receiver destuffing.', arq: 'Stop-and-Wait vs Go-Back-N vs Selective Repeat.', cong: 'Queue, buffer overflow and packet drops.', learn: 'Concepts, formulas and viva questions.' };
$('homeCards').innerHTML = TABS.slice(1).map(t => `<div class="card c4"><h3>${t[1]}</h3><p class="lead">${DESC[t[0]]}</p><button class="btn" data-t="${t[0]}">Open laboratory</button></div>`).join('');
$('homeCards').onclick = e => e.target.dataset.t && show(e.target.dataset.t);

/* ---------- Error detection ---------- */
$('dRun').onclick = () => {
  const bytes = BB.strBytes($('dText').value); if (!bytes.length) { $('dOut').innerHTML = '<span class="bad">Enter some text.</span>'; return; }
  const nbits = bytes.length * 8, odd = $('dPar').value === 'odd';
  const flips = $('dFlip').value.split(',').map(s => s.trim()).filter(Boolean).map(Number);
  if (flips.some(i => !Number.isInteger(i) || i < 0 || i >= nbits)) { $('dOut').innerHTML = `<span class="bad">Flip indices must be integers 0..${nbits - 1}.</span>`; return; }
  const bad = bytes.slice(); new Set(flips).forEach(i => bad[i >> 3] ^= 0x80 >> (i & 7));
  const par = BB.parityBit(bytes, odd), cs = BB.inetChecksum(bytes), c8 = BB.crc8(bytes), c16 = BB.crc16(bytes);
  const eff = new Set(flips).size, row = (n, v, det) => `<tr><td>${n}</td><td>${v}</td><td class="${det ? 'ok' : 'bad'}">${eff ? (det ? 'ERROR DETECTED' : 'NOT detected') : 'no error injected'}</td></tr>`;
  $('dOut').innerHTML = `<pre>Bytes : ${bytes.map(bin8).join(' ')}\nCorrupt: ${bad.map(bin8).join(' ')}   (flipped ${eff} bit${eff === 1 ? '' : 's'})</pre>
  <table><tr><th>Method</th><th>Value sent</th><th>Receiver verdict</th></tr>
  ${row((odd ? 'Odd' : 'Even') + ' parity', par, !BB.parityOk(bad, par, odd))}
  ${row('Internet checksum', hex(cs, 4), !BB.inetVerify(bad, cs))}
  ${row('CRC-8 (0x07)', hex(c8, 2), BB.crc8(bad) !== c8)}
  ${row('CRC-16-CCITT', hex(c16, 4), BB.crc16(bad) !== c16)}</table>
  <p class="lead">Tip: flip two bits (e.g. <code>3,5</code>) – a single parity bit misses an even number of flips.</p>`;
};
let cw = '', gen = '';
function drawCrc() {
  const ok = BB.crcVerify(cw, gen);
  $('cOut').innerHTML = $('cOut').dataset.steps + `<p>Codeword (click a bit to flip it):</p><div>${cw.split('').map((b, i) => `<span class="bit ${b !== $('cOut').dataset.orig[i] ? 'flip' : ''}" data-i="${i}">${b}</span>`).join('')}</div>
  <p>Receiver divides the codeword by the generator: <span class="${ok ? 'ok' : 'bad'}">${ok ? 'remainder 0 – accepted' : 'non-zero remainder – corruption detected'}</span></p>`;
}
$('cRun').onclick = () => {
  const d = $('cData').value.trim(); gen = $('cGen').value.trim(); const r = BB.crcBits(d, gen);
  if (r.err) { $('cOut').innerHTML = `<span class="bad">${esc(r.err)}</span>`; $('cOut').dataset.steps = ''; return; }
  const g = gen.length;
  $('cOut').dataset.steps = `<pre>1. Data      : ${d}\n2. Generator : ${gen}  (degree ${g - 1})\n3. Append ${g - 1} zeros: ${d}${'0'.repeat(g - 1)}\n4. XOR division:\n${r.steps.map((s, k) => `   step ${k + 1} @bit ${s.i}: ${s.before} XOR ${gen} = ${s.after}`).join('\n') || '   (no leading 1 bits)'}\n5. Remainder (CRC): ${r.rem}\n6. Codeword sent: ${d}${r.rem}</pre>`;
  cw = d + r.rem; $('cOut').dataset.orig = cw; drawCrc();
};
$('cOut').onclick = e => { const i = e.target.dataset.i; if (i === undefined) return; cw = cw.slice(0, +i) + (cw[i] === '1' ? '0' : '1') + cw.slice(+i + 1); drawCrc(); };

/* ---------- Hamming ---------- */
let hCw = [], hOrig = [];
const HL = ['P1', 'P2', 'D1', 'P4', 'D2', 'D3', 'D4'];
function drawHam() {
  const r = BB.hamDecode(hCw), flips = hCw.filter((b, i) => b !== hOrig[i]).length;
  $('hOut').innerHTML = `<p>Positions 1–7 (click to flip):</p>${hCw.map((b, i) => `<span class="bit ${HL[i][0] === 'P' ? 'par' : ''} ${b !== hOrig[i] ? 'flip' : ''}" data-i="${i}">${b}<small>${i + 1}·${HL[i]}</small></span>`).join('')}
  <pre>S1 (pos 1,3,5,7) = ${r.s1}\nS2 (pos 2,3,6,7) = ${r.s2}\nS4 (pos 4,5,6,7) = ${r.s4}\nSyndrome = S4·4 + S2·2 + S1 = ${r.syn}  ${r.syn ? '→ error at position ' + r.syn : '→ no error'}\nCorrected codeword: ${r.fixed.join('')}\nRecovered data    : ${r.data.join('')}</pre>
  <p class="${r.data.join('') === hOrig[2] + '' + hOrig[4] + hOrig[5] + hOrig[6] ? 'ok' : 'bad'}">${flips > 1 ? 'Multiple bits flipped: Hamming(7,4) cannot reliably correct this.' : 'Data recovered correctly.'}</p>`;
}
$('hRun').onclick = () => { const v = $('hIn').value.trim(); if (!/^[01]{4}$/.test(v)) { $('hOut').innerHTML = '<span class="bad">Enter exactly 4 bits.</span>'; return; } hOrig = BB.hamEncode(v.split('').map(Number)); hCw = hOrig.slice(); drawHam(); };
$('hOut').onclick = e => { const i = e.target.closest('[data-i]'); if (!i) return; hCw[+i.dataset.i] ^= 1; drawHam(); };

/* ---------- Framing ---------- */
$('fbRun').onclick = () => {
  const s = $('fBits').value.trim(); if (!/^[01]+$/.test(s)) { $('fbOut').innerHTML = '<span class="bad">Bits only (0/1).</span>'; return; }
  const st = BB.bitStuff(s), back = BB.bitUnstuff(st);
  $('fbOut').innerHTML = `<pre>Original : ${s}\nStuffed  : ${st}   (+${st.length - s.length} inserted 0s)\nFrame    : 01111110 ${st} 01111110\nDestuffed: ${back}\n</pre><p class="${back === s ? 'ok' : 'bad'}">${back === s ? 'Receiver reconstructed the original data.' : 'Mismatch!'}</p>`;
};
$('fyRun').onclick = () => {
  const b = BB.strBytes($('fText').value); if (!b.length) { $('fyOut').innerHTML = '<span class="bad">Enter text.</span>'; return; }
  const st = BB.byteStuff(b), back = BB.byteUnstuff(st), h = a => a.map(x => x.toString(16).toUpperCase().padStart(2, '0')).join(' ');
  $('fyOut').innerHTML = `<pre>Original: ${h(b)}\nStuffed : ${h(st)}   (+${st.length - b.length} ESC bytes)\nFrame   : 7E ${h(st)} 7E\nDestuffed: ${h(back)}</pre><p class="${h(back) === h(b) ? 'ok' : 'bad'}">Receiver reconstructed the original bytes.</p>`;
};

/* ---------- Charts ---------- */
function bars(cv, groups, names, colors) {
  const x = cv.getContext('2d'), W = cv.width, H = cv.height; x.clearRect(0, 0, W, H); x.font = '12px system-ui'; x.fillStyle = css('--text');
  const gw = (W - 40) / groups.length;
  groups.forEach((g, gi) => g.vals.forEach((v, vi) => {
    const bw = gw / (g.vals.length + 1), h = (H - 50) * v / g.max, bx = 30 + gi * gw + vi * bw + bw / 2;
    x.fillStyle = colors[vi]; x.fillRect(bx, H - 30 - h, bw * .85, h); x.fillStyle = css('--text'); x.fillText(+v.toFixed(2), bx, H - 34 - h);
  }));
  groups.forEach((g, gi) => { x.fillStyle = css('--text'); x.fillText(g.name, 30 + gi * gw + 8, H - 10); });
  names.forEach((n, i) => { x.fillStyle = colors[i]; x.fillRect(W - 150, 6 + i * 16, 10, 10); x.fillStyle = css('--text'); x.fillText(n, W - 134, 15 + i * 16); });
}

/* ---------- ARQ ---------- */
const AF = [['frames', 'Frames', 50], ['payload', 'Payload (bytes)', 100], ['window', 'Window size', 4], ['loss', 'Frame loss probability (0–1)', 0.1], ['ackLoss', 'ACK loss probability (0–1)', 0.05], ['delay', 'One-way delay (ms)', 5], ['maxRetx', 'Max retransmissions per frame', 8], ['seed', 'Random seed', 42]];
$('arqForm').innerHTML = AF.map(f => `<label>${f[1]}</label><input id="a_${f[0]}" type="number" step="any" value="${f[2]}">`).join('');
const PN = { sw: 'Stop-and-Wait', gbn: 'Go-Back-N', sr: 'Selective Repeat' };
let hist = []; try { hist = JSON.parse(localStorage.getItem('bitbridge_hist') || '[]'); } catch (e) { hist = []; }
function saveHist() { try { localStorage.setItem('bitbridge_hist', JSON.stringify(hist.slice(-50))); } catch (e) { } drawHist(); }
function drawHist() {
  $('arqHist').innerHTML = hist.length ? `<table><tr><th>#</th><th>Config (frames/win/loss/ack/delay/retx/seed)</th><th>Protocol</th><th>Delivered</th><th>Attempts</th><th>Time ms</th><th>Efficiency</th></tr>${hist.slice(-10).reverse().map(h => `<tr><td>${h.id}</td><td>${esc(h.cfg)}</td><td>${h.p}</td><td>${h.del}</td><td>${h.att}</td><td>${h.t}</td><td>${h.eff}</td></tr>`).join('')}</table>` : '<p class="lead">No experiments yet.</p>';
}
let quiet = false;
$('arqRun').onclick = () => {
  const c = {}; AF.forEach(f => c[f[0]] = Number($('a_' + f[0]).value));
  const rs = ['sw', 'gbn', 'sr'].map(p => BB.arq(p, c));
  if (!rs[0]) { $('arqErr').textContent = 'Invalid input: frames 1–1000, payload 1–1500, window 1–64, probabilities 0–1, delay 0–10000, retx 0–100 (integers where applicable).'; return; }
  $('arqErr').textContent = '';
  $('arqOut').innerHTML = `<table><tr><th>Protocol</th><th>Seq. numbers needed</th><th>Attempts</th><th>Delivered</th><th>Retx</th><th>Failed</th><th>Time (ms)</th><th>Throughput (kbit/s)</th><th>Goodput (kbit/s)</th><th>Efficiency</th><th>Loss %</th></tr>
  ${['sw', 'gbn', 'sr'].map((p, i) => { const r = rs[i]; return `<tr><td>${PN[p]}</td><td>${BB.seqSpace(p, c.window)}</td><td>${r.attempts}</td><td>${r.delivered}</td><td>${r.retx}</td><td>${r.failed}</td><td>${r.time}</td><td>${r.throughput.toFixed(2)}</td><td>${r.goodput.toFixed(2)}</td><td>${(r.efficiency * 100).toFixed(1)}%</td><td>${r.lossRate.toFixed(1)}</td></tr>`; }).join('')}</table>`;
  const mt = Math.max(...rs.map(r => r.time), 1), ma = Math.max(...rs.map(r => r.attempts), 1);
  bars($('arqChart'), [{ name: 'Time (ms)', vals: rs.map(r => r.time), max: mt }, { name: 'Attempts', vals: rs.map(r => r.attempts), max: ma }, { name: 'Efficiency %', vals: rs.map(r => r.efficiency * 100), max: 100 }], Object.values(PN), ['#0D9488', '#5EEAD4', '#E6EEF6']);
  const best = rs.reduce((a, r, i) => r.time < rs[a].time ? i : a, 0), w = Object.values(PN);
  $('arqExplain').textContent = `Fastest here: ${w[best]} (${rs[best].time} ms). Go-Back-N resends every frame after a loss (more attempts); Selective Repeat resends only missing frames; Stop-and-Wait sends one frame per round trip so it is slow when delay is large. If a frame exhausts its retry limit the transfer aborts and the remaining frames count as failed.`;
  const id = (hist.length ? hist[hist.length - 1].id : 0) + 1, cfg = [c.frames, c.window, c.loss, c.ackLoss, c.delay, c.maxRetx, c.seed].join('/');
  ['sw', 'gbn', 'sr'].forEach((p, i) => hist.push({ id, cfg, p: PN[p], del: rs[i].delivered, att: rs[i].attempts, t: rs[i].time, eff: (rs[i].efficiency * 100).toFixed(1) + '%' }));
  if (!quiet) saveHist();
};
$('arqCsv').onclick = () => {
  const rows = [['id', 'config', 'protocol', 'delivered', 'attempts', 'time_ms', 'efficiency']].concat(hist.map(h => [h.id, h.cfg, h.p, h.del, h.att, h.t, h.eff]));
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([rows.map(r => r.join(',')).join('\n')], { type: 'text/csv' })); a.download = 'bitbridge_experiments.csv'; a.click();
};
$('arqClear').onclick = () => { hist = []; saveHist(); };
drawHist();

/* ---------- Congestion ---------- */
const CF = [['bw', 'Link bandwidth (kbit/s)', 1000], ['pkt', 'Packet size (bytes)', 125], ['arr', 'Arrival rate (packets/s)', 800], ['buf', 'Router buffer (packets)', 20], ['dur', 'Duration (ms)', 2000]];
$('congForm').innerHTML = CF.map(f => `<label>${f[1]}</label><input id="g_${f[0]}" type="number" step="any" value="${f[2]}">`).join('');
function runCong() {
  const c = {}; CF.forEach(f => c[f[0]] = Number($('g_' + f[0]).value)); const r = BB.cong(c);
  if (!r) { $('congErr').textContent = 'Invalid input (bandwidth > 0, packet 1–9000 B, arrival ≤ 100000 pps, buffer 1–10000, duration 1–60000 ms).'; return; }
  $('congErr').textContent = '';
  $('congOut').innerHTML = `<table><tr><th>Service rate</th><th>Arrived</th><th>Served</th><th>Dropped</th><th>Drop %</th><th>Peak queue</th><th>Avg queue</th><th>Utilization</th><th>Avg queueing delay</th></tr><tr><td>${r.svc.toFixed(0)} pkt/s</td><td>${r.arrived}</td><td>${r.served}</td><td>${r.dropped}</td><td>${r.dropPct.toFixed(1)}</td><td>${r.maxQ}</td><td>${r.avgQ.toFixed(2)}</td><td>${(r.util * 100).toFixed(1)}%</td><td>${r.delay.toFixed(2)} ms</td></tr></table>
  <p class="lead">${c.arr > r.svc ? 'Arrivals exceed the link service rate: the queue fills, then the buffer overflows and packets are dropped (bottleneck).' : 'Service rate is at least the arrival rate: the queue stays short.'}</p>`;
  const cv = $('congChart'), x = cv.getContext('2d'), W = cv.width, H = cv.height; x.clearRect(0, 0, W, H);
  x.strokeStyle = css('--teal'); x.lineWidth = 2; x.beginPath();
  r.trace.forEach((q, i) => { const px = 30 + (W - 40) * i / Math.max(1, r.trace.length - 1), py = H - 25 - (H - 45) * q / c.buf; i ? x.lineTo(px, py) : x.moveTo(px, py); }); x.stroke();
  x.strokeStyle = css('--err'); x.setLineDash([4, 4]); x.beginPath(); x.moveTo(30, 20); x.lineTo(W - 10, 20); x.stroke(); x.setLineDash([]);
  x.fillStyle = css('--text'); x.font = '12px system-ui'; x.fillText('buffer limit = ' + c.buf + ' packets', 36, 14); x.fillText('queue length vs time (0 – ' + c.dur + ' ms)', 36, H - 6);
}
$('congRun').onclick = runCong;
document.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { const svc = Number($('g_bw').value) * 1000 / (8 * Number($('g_pkt').value)); $('g_arr').value = Math.round(svc * Number(b.dataset.f)); runCong(); });

/* ---------- Learning center ---------- */
const L = [
 ['CRC', 'Sender appends the remainder of dividing data·2^r by a generator polynomial (mod-2 / XOR). Receiver divides the codeword; non-zero remainder means error.', 'Formula: codeword = data·2^r + remainder. Detects all single-bit errors and all bursts ≤ r bits.', 'Viva: Why must the generator start and end with 1?'],
 ['Parity & Checksum', 'Parity adds one bit to make the count of 1s even/odd. Internet checksum sums 16-bit words with end-around carry and complements the result.', 'Parity misses an even number of flips. Checksum is weaker than CRC for burst errors.', 'Viva: Which two bit flips fool a single parity bit?'],
 ['Hamming(7,4)', '4 data bits + 3 parity bits at positions 1,2,4. Syndrome S4S2S1 equals the position of a single wrong bit.', 'Corrects 1 error. Cannot reliably handle 2 errors (needs extended Hamming).', 'Viva: Why are parity bits at powers of two?'],
 ['Framing', 'Bit stuffing inserts 0 after five consecutive 1s so the flag 01111110 never appears in data. Byte stuffing escapes FLAG/ESC bytes.', 'Overhead depends on data content.', 'Viva: What is the worst case for bit stuffing?'],
 ['ARQ', 'Stop-and-Wait: 1 frame per round trip. Go-Back-N: cumulative ACK, receiver window 1, resend everything after the loss. Selective Repeat: buffering receiver, resend only lost frames.', 'Sequence space: SW 2, GBN ≥ W+1, SR ≥ 2W. Efficiency = useful data / total transmitted data.', 'Viva: Why does Selective Repeat need 2W sequence numbers?'],
 ['Performance & Congestion', 'Throughput = delivered bits / time; goodput counts payload only. Queue overflows when arrival rate exceeds service rate for long enough.', 'Utilization = served / capacity. Little\'s law: avg wait = avg queue / throughput.', 'Viva: Why do bigger buffers not always fix congestion?']];
$('learnCards').innerHTML = L.map(l => `<div class="card c6"><h3>${l[0]}</h3><p>${l[1]}</p><p class="lead">${l[2]}</p><span class="tag">${l[3]}</span></div>`).join('');

show(TABS.some(t => t[0] === location.hash.slice(1)) ? location.hash.slice(1) : 'home');
$('dRun').click(); $('cRun').click(); $('hRun').click(); $('fbRun').click(); $('fyRun').click(); quiet = true; $('arqRun').click(); quiet = false; $('congRun').click();
})();
