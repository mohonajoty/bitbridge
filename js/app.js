// JavaScript only reads inputs and shows results. All calculations are done in C.
const $ = id => document.getElementById(id);
$('nojs').hidden = true;
window.onerror = msg => { $('status').textContent = 'Error: ' + msg; };
let C, M, steps = 0, at = 0, timer, events = [], player;

// Each result: name and easy meaning (same order as metric() in arq.c)
const NAMES = [
  ['Attempts', 'Times a frame was sent'], ['Bit error rate', 'Flipped bits ÷ sent bits'],
  ['Frame error rate', 'Damaged sends ÷ all sends'], ['Throughput', 'Sent bits ÷ total time'],
  ['Goodput', 'Delivered data bits ÷ total time'], ['Retransmission rate', 'Repeat sends ÷ all sends'],
  ['Delivery %', 'Delivered frames ÷ all frames × 100'], ['Efficiency %', 'Delivered data bits ÷ sent bits × 100'],
  ['Delay (seconds)', 'Total simulated time'], ['Retransmissions', 'Times a frame was sent again'],
  ['Undetected errors', 'Damaged frames the CRC missed']];
const OUTCOME = ['Delivered. ACK received.', 'Damaged. Receiver rejected it. Send again.',
  'ACK lost. Sender waited, then timed out.', 'ACK damaged. Sender waited, then timed out.'];
// Source code page: step title and what the file does
const FILES = {
  'index.html': ['1. HTML', 'Builds the page: text, inputs and buttons.'],
  'css/style.css': ['2. CSS', 'Controls colours, spacing and layout.'],
  'js/app.js': ['3. JavaScript', 'Connects the buttons to the C engine and shows results.'],
  'src/bitbridge.h': ['4. C header', 'Lists the functions the C files share.'],
  'src/crc.c': ['5. C: data and CRC', 'Turns text into bits and calculates the CRC.'],
  'src/lab.c': ['7. C: labs', 'Long division and the break-a-bit test.'],
  'src/arq.c': ['6. C: channel and ARQ', 'Adds noise, checks frames, resends and measures.']};

// Read a C string from WebAssembly memory
const str = p => { let s = ''; while (M[p]) s += String.fromCharCode(M[p++]); return s; };
const nums = () => NAMES.map((_, i) => +C.metric(i).toFixed(4));
const hex = v => '0x' + (v >>> 0).toString(16).toUpperCase();

// Send the inputs to C and run one simulation
function sim(noise) {
  const v = $('msg').value;
  const rates = [noise, +$('al').value, +$('ac').value];
  if (!v || v.length > 512 || [...v].some(c => c.charCodeAt(0) > 127)) return -1;
  if (rates.some(x => !(x >= 0 && x <= 100))) return -1;
  [...v + '\0'].forEach((c, i) => M[C.input.value + i] = c.charCodeAt(0));
  const n = $('mode').value == 't' ? C.text_to_binary() : C.use_binary();
  if (n < 0) return -1;
  C.calculate_crc(C.data.value, n, +$('ct').value, 1);
  steps = Math.min(n, 128); at = 0;
  return C.run_stop_wait_arq(+$('fs').value, +$('ct').value, noise / 100, rates[1] / 100,
    rates[2] / 100, +$('mr').value, $('sd').value >>> 0);
}

// Show results and the event list
function run() {
  clearTimeout(player);
  const count = sim(+$('np').value);
  if (count < 0) {
    $('status').textContent = 'Please check: up to 64 text characters or 512 bits, percentages 0–100, retries 0–10.';
    return;
  }
  $('status').textContent = C.metric(11) ? 'Success: every frame was delivered and confirmed.'
    : 'Stopped: the retry limit was reached.';
  $('metrics').innerHTML = nums().map((x, i) =>
    `<div class="box">${NAMES[i][0]}<strong>${x}</strong><small>${NAMES[i][1]}</small></div>`).join('');
  let html = '';
  events = [];
  for (let i = 0; i < count; i++) {
    const [frame, seq, attempt, flips, out, dup] = new Int32Array(C.memory.buffer, C.event(i), 6);
    const s = str(C.event_bits(i, 0)), r = str(C.event_bits(i, 1));
    const marked = [...r].map((c, j) => c == s[j] ? c : `<b class="x">${c}</b>`).join('');
    events.push({ frame, attempt, flips, out, s, r, a: str(C.event_text(i, 0)), b: str(C.event_text(i, 1)) });
    html += `<details><summary>Frame ${frame}, try ${attempt}: ${OUTCOME[out]}${dup ? ' Duplicate ignored.' : ''}</summary>
      Sequence number: ${seq}<br>Sent: <code>${s}</code><br>Received: <code>${marked}</code><br>Flipped bits: ${flips}</details>`;
  }
  $('log').innerHTML = html;
  // One simple card for every try
  const esc = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const pass = events.filter(e => !e.out).length;
  $('board').innerHTML = `<p><b><i class="fa-solid fa-circle-check"></i> Passed: ${pass}</b> &nbsp; <b><i class="fa-solid fa-circle-xmark"></i> Failed: ${events.length - pass}</b></p>` +
    '<table><tr><th>Frame / try<th>Sent → arrived<th>Result<th>Why</tr>' +
    events.map(e => `<tr class="${e.out ? 'fail' : 'pass'}"><td>${e.frame} / ${e.attempt}<td>${esc(e.a)} → ${esc(e.b)}
      <td>${e.out ? '<i class="fa-solid fa-circle-xmark"></i> FAIL' : '<i class="fa-solid fa-circle-check"></i> PASS'}<td>${[e.flips ? 'Undetected error' : 'Correct, ACK received',
        'Damaged by noise', 'ACK lost', 'ACK damaged'][e.out]}`).join('') + '</table>';
  // The answer in plain words. The received message is rebuilt by C.
  const got = str($('mode').value == 't' ? C.received_text() : C.received_bits());
  const safe = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const damaged = events.filter(e => e.flips).length;
  const noisy = events.filter(e => e.attempt == 1)
    .map(e => [...e.b].map((c, j) => c == e.a[j] ? safe(c) : `<b class="x">${safe(c)}</b>`).join('')).join('');
  $('output').innerHTML = `<h2>Output</h2>
    <p>You sent:</p><div class="box"><strong>${safe($('msg').value)}</strong></div>
    <p>After noise, on the first try (red = changed letter):</p><div class="box"><strong>${noisy}</strong></div>
    <p>Receiver got, after CRC check and resending:</p><div class="box"><strong>${safe(got) || 'nothing'}</strong></div>
    <p>${C.metric(11) ? '<i class="fa-solid fa-circle-check"></i> The whole message arrived and was confirmed.' : '<i class="fa-solid fa-circle-xmark"></i> Stopped: too many failed tries.'}<br>
    Frames were sent ${events.length} times. ${damaged} were damaged by noise. ${C.metric(9)} were sent again.</p>`;
  const crcLen = [8, 16, 32][+$('ct').value];
  $('frames').innerHTML = '<table><tr><th>Frame<th>Seq<th>Data<th>CRC' + events.filter(e => e.attempt == 1)
    .map(e => `<tr><td>${e.frame}<td>${e.s[0]}<td><code>${e.s.slice(1, -crcLen)}</code><td><code>${e.s.slice(-crcLen)}</code>`).join('') + '</table>';
  $('dash').innerHTML = ['Simulations', 'Frame sends', 'Damaged frames', 'Retransmissions']
    .map((t, i) => `<div class="box">${t}<strong>${C.totals(i)}</strong></div>`).join('') +
    `<div class="box">Latest status<small>${$('status').textContent}</small></div>`;
  show();
  division();
  C.lab_load();
  lab();
}

// Long division rows come from C
function division() {
  const n = C.long_division();
  let prev = str(C.data.value).slice(0, n) + '00000000';
  let text = 'Start  ' + prev + '\n';
  for (let i = 0; i < n; i++) {
    const now = str(C.division_row(i));
    if (prev[i] == '1') text += `XOR    ${' '.repeat(i)}100000111\n       ${now}\n`;
    prev = now;
  }
  $('div').textContent = text + 'CRC = ' + prev.slice(n);
}

// Break a bit: C flips the bit and checks the CRC
function lab() {
  $('lab').innerHTML = [...str(C.lab_bits())].map((b, i) => `<button data-i="${i}">${b}</button>`).join('');
  const type = +$('ct').value, sent = str(C.event_bits(0, 0));
  const changed = [];
  [...$('lab').children].forEach((btn, i) => {
    if (btn.textContent != sent[i]) { btn.style.background = '#F87171'; changed.push(i + 1); }
  });
  const ok = C.lab_check(type);
  const why = !changed.length ? 'Nothing was damaged, so both numbers are the same.'
    : ok ? 'You changed bits in a pattern that gives the same CRC. This is a rare undetected error.'
    : 'You changed the frame, so the two numbers no longer match.';
  $('verdict').innerHTML = `<div class="box ${ok ? 'pass' : 'fail'}">
    <span>Changed bit positions: <b>${changed.join(', ') || 'none'}</b></span>
    <span>CRC calculated from the data: <b>${hex(C.lab_crc(type, 0))}</b></span>
    <span>CRC that arrived: <b>${hex(C.lab_crc(type, 1))}</b></span>
    <b>${ok ? '<i class="fa-solid fa-circle-check"></i> Match: the receiver accepts and sends ACK.' : '<i class="fa-solid fa-circle-xmark"></i> No match: the receiver throws the frame away. No ACK, so the sender sends it again.'}</b>
    <span>Why: ${why}</span></div>`;
  [...$('lab').querySelectorAll('button')].forEach(btn => btn.onclick = () => { C.lab_flip(+btn.dataset.i); lab(); });
}

// One step of the CRC calculation, taken from the C trace
function show() {
  if (!steps) return;
  const [bit, before, x, after] = new Int32Array(C.memory.buffer, C.trace.value + at * 16, 4);
  const poly = ['0x07', '0x1021', '0x04C11DB7'][$('ct').value];
  $('step').innerHTML = `<h2>Step ${at + 1} of ${steps}</h2>
    <p>1. The register holds ${hex(before)}. The next data bit is ${bit}.</p>
    <p>2. Top register bit XOR data bit = ${x}.</p>
    <p>3. ${x ? `Shift left, then XOR with ${poly}.` : 'Only shift left.'}</p>
    <p>4. New register: <b>${hex(after)}</b></p>`;
}
const go = d => { at = Math.max(0, Math.min(steps - 1, at + d)); show(); };

// Line graph drawn from values returned by C
function chart(title, unit, noise, values) {
  const max = Math.max(...values) || 1;
  const x = i => 45 + i * 260 / (values.length - 1), y = v => 130 - v / max * 100;
  return `<h2>${title}</h2><small>Up: ${unit}. Across: noise %.</small>
    <svg viewBox="0 0 330 160" width="100%"><path d="M30 20V130H320" fill="none" stroke="#94A3A0"/>
    <polygon class="area" fill="#00C87833" points="45,130 ${values.map((v, i) => x(i) + ',' + y(v)).join(' ')} 305,130"/>
    <polyline pathLength="1" fill="none" stroke="#00C878" stroke-width="3" points="${values.map((v, i) => x(i) + ',' + y(v)).join(' ')}"/>
    ${values.map((v, i) => `<circle cx="${x(i)}" cy="${y(v)}" r="4" fill="#A7F3D0" style="animation-delay:${.2 + i * .25}s"/>
    <text x="${x(i)}" y="${y(v) - 8}" fill="#F0FDF4" font-size="10" text-anchor="middle">${+v.toFixed(2)}</text>
    <text x="${x(i)}" y="148" fill="#94A3A0" font-size="11" text-anchor="middle">${noise[i]}%</text>`).join('')}</svg>`;
}

// Animation: the frame goes to the receiver, then the reply (ACK) comes back
function animate() {
  clearTimeout(player);
  const pkt = $('pkt');
  let i = 0;
  // Move the packet between positions given in % of the wire
  const move = (a, b, ms) => {
    pkt.getAnimations().forEach(x => x.cancel());
    pkt.animate([a, b].map(p => ({ left: p + '%', transform: `translateX(-${p}%)` })),
      { duration: ms, easing: 'linear', fill: 'forwards' });
  };
  const look = (text, color, say, icon = 'envelope') => {
    pkt.innerHTML = `<i class="fa-solid fa-${icon}"></i> ` + text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    pkt.style.background = color;
    $('now').textContent = say;
  };
  const wait = (ms, then) => { player = setTimeout(then, ms); };
  const next = () => {
    const e = events[i++];
    if (!e) { $('now').textContent = 'Finished. See the full list below.'; return; }
    const tag = `Frame ${e.frame}, try ${e.attempt}. `;
    look(`Frame ${e.frame}: ${e.a}`, '#A7F3D0', tag + 'Sending to the receiver.');
    move(0, 50, 1100);
    wait(1100, () => {
      if (e.flips) look(e.b, '#F87171', tag + 'Noise flipped a bit on the way.', 'bolt');
      move(50, 100, 1100);
      wait(1400, () => {
        if (e.out == 1) {
          look('Rejected', '#F87171', tag + 'CRC does not match. No ACK, so the sender will try again.', 'circle-xmark');
          return wait(2200, next);
        }
        look('Accepted', '#00C878', tag + 'CRC matches.', 'circle-check');
        wait(1000, () => {
          look('ACK', '#FACC15', tag + 'The receiver sends an ACK back.', 'reply');
          move(100, 50, 1100);
          wait(1100, () => {
            if (e.out == 2) look('ACK lost', '#F87171', tag + 'The ACK was lost. The sender times out.', 'link-slash');
            else {
              if (e.out == 3) look('ACK', '#F87171', tag + 'The ACK was damaged. The sender cannot trust it.', 'bolt');
              move(50, 0, 1100);
            }
            wait(2000, next);
          });
        });
      });
    });
  };
  next();
}

function compare() {
  let html = '<table><tr><th>Noise<th>Bit errors<th>Frame errors<th>Resends<th>Goodput<th>Delivered';
  const levels = [...new Set([0, 1, 5, 10, 20, +$('np').value])].sort((a, b) => a - b);
  const rows = [];
  for (const n of levels) {
    if (sim(n) < 0) return;
    const v = nums();
    rows.push(v);
    html += `<tr><td>${n}%<td>${v[1]}<td>${v[2]}<td>${v[9]}<td>${v[4]}<td><meter max="100" value="${v[6]}"></meter> ${v[6]}%`;
  }
  $('table').innerHTML = html + '</table>';
  $('charts').innerHTML = [['Bit error rate', 1, 'share of bits'], ['Frame error rate', 2, 'share of sends'],
    ['Throughput', 3, 'bit/s'], ['Goodput', 4, 'bit/s'], ['Retransmissions', 9, 'count'], ['Delivery success', 6, '%']]
    .map(([t, i, u]) => chart(t, u, levels, rows.map(r => r[i]))).join('');
  run();
}

// The preview keeps the files inside window.BB. The project folder loads them normally.
async function load() {
  const name = $('file').value;
  $('about').textContent = FILES[name][1];
  $('src').textContent = window.BB ? BB.src[name] : await (await fetch(name)).text();
}

$('run').onclick = run;
$('cmp').onclick = compare;
$('repair').onclick = () => { C.lab_load(); lab(); };
$('anim').onclick = animate;
document.querySelectorAll('[data-s]').forEach(b => b.onclick = () => {
  ['np', 'al', 'ac', 'mr'].forEach((id, i) => $(id).value = b.dataset.s.split(',')[i]);
  run();
  [...$('nav').children].find(n => n.textContent == '1. Simulate').click();
  $('board').scrollIntoView();
});
$('prev').onclick = () => go(-1);
$('next').onclick = () => go(1);
$('reset').onclick = () => go(-999);
$('play').onclick = () => {
  if (timer) { clearInterval(timer); timer = 0; } else timer = setInterval(() => go(1), 800);
};
$('file').innerHTML = Object.entries(FILES).map(([f, d]) => `<option value="${f}">${d[0]} (${f})</option>`).join('');
$('file').onchange = load;
$('copy').onclick = () => navigator.clipboard.writeText($('src').textContent);
const tabs = document.querySelectorAll('main');
tabs.forEach((tab, i) => {
  const b = document.createElement('button');
  b.textContent = tab.dataset.t;
  const icon = ['house', 'gauge-high', 'divide', 'hammer', 'reply', 'play', 'shoe-prints', 'chart-line', 'code'][i];
  b.insertAdjacentHTML('afterbegin', `<i class="fa-solid fa-${icon}"></i> `);
  if (!i) b.className = 'on';
  b.onclick = () => {
    tabs.forEach(o => o.hidden = o != tab);
    [...$('nav').children].forEach(o => o.className = o == b ? 'on' : '');
  };
  $('nav').append(b);
});

// Load the compiled C engine
(async () => {
  try {
    const bytes = window.BB ? Uint8Array.from(atob(BB.wasm), c => c.charCodeAt(0))
      : await (await fetch('wasm/bitbridge.wasm')).arrayBuffer();
    try {
      C = (await WebAssembly.instantiate(bytes)).instance.exports;
    } catch (blocked) {
      // Some pages block WebAssembly. Use the same C code converted to JavaScript.
      if (!window.cEngine) throw blocked;
      C = cEngine();
    }
    M = new Uint8Array(C.memory.buffer);
    load(); compare();
  } catch (e) {
    $('status').textContent = 'Could not load the C engine: ' + e.message;
  }
})();
