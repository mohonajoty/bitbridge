/* Runs the native C program and the JS port on the same inputs and compares counts. Usage: node scripts/compare_c_js.js */
const { execFileSync } = require('child_process'); const BB = require('../assets/js/bitbridge-core.js');
let bad = 0, n = 0;
const kv = s => Object.fromEntries(s.trim().split(/\s+/).slice(1).map(x => x.split('=')));
for (const c of [[50,100,4,.1,.05,5,8,42],[200,64,8,.3,.2,5,50,7],[30,100,3,.6,.5,2,3,99],[100,10,16,.05,0,20,10,5],[20,100,2,1,0,3,4,1],[20,100,2,0,1,3,4,1],[500,200,10,.2,.2,1,30,123]]) {
  const out = execFileSync('./bitbridge', ['arq', ...c.map(String)]).toString().trim().split('\n');
  ['sw', 'gbn', 'sr'].forEach((p, i) => {
    const k = kv(out[i]), r = BB.arq(p, { frames: c[0], payload: c[1], window: c[2], loss: c[3], ackLoss: c[4], delay: c[5], maxRetx: c[6], seed: c[7] });
    const same = +k.attempts === r.attempts && +k.delivered === r.delivered && +k.retx === r.retx && +k.failed === r.failed && +k.lost === r.lost && +k.time === r.time && Math.abs(+k.thr - r.throughput) < 1e-3;
    n++; if (!same) { bad++; console.log('MISMATCH', p, c.join(','), out[i], JSON.stringify(r)); }
  });
}
for (const c of [[1000,125,3000,10,1000],[1000,125,500,10,1000],[2000,500,700,50,5000],[500,1000,100,5,2000]]) {
  const k = kv('x ' + execFileSync('./bitbridge', ['cong', ...c.map(String)]).toString()), r = BB.cong({ bw: c[0], pkt: c[1], arr: c[2], buf: c[3], dur: c[4] });
  const same = +k.arrived === r.arrived && +k.served === r.served && +k.dropped === r.dropped && +k.maxq === r.maxQ && +k.finalq === r.finalQ && Math.abs(+k.avgq - r.avgQ) < 1e-3;
  n++; if (!same) { bad++; console.log('MISMATCH cong', c.join(','), k, r.arrived, r.served, r.dropped); }
}
console.log(`compared ${n} scenarios, mismatches: ${bad}`); process.exit(bad ? 1 : 0);
