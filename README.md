# BitBridge – Data Communication Laboratory

Interactive educational project: **C implementations** of core data-communication algorithms plus a **static website** (GitHub-Pages ready) that visualises them.

## What is implemented
| Area | C module (`src/`) | In the website |
|---|---|---|
| Error detection | `crc.c` (CRC-8, CRC-16-CCITT, bit-string polynomial division), `checksum_parity.c` (parity, RFC 1071 checksum) | Error Detection lab with bit-flip injection and step-by-step CRC division |
| Error correction | `hamming.c` Hamming(7,4) | Click-to-flip positions, syndrome, correction |
| Framing | `framing.c` bit stuffing, byte stuffing, character count | Framing lab (stuff / destuff) |
| ARQ | `protocols.c` Stop-and-Wait, Go-Back-N, Selective Repeat (seeded simulation) | Side-by-side comparison, chart, history, CSV export |
| Performance | `network.c` throughput, goodput, efficiency, retransmission and loss rate | Shown in the ARQ comparison table |
| Congestion | `network.c` single-queue discrete simulation | Congestion lab with queue-length plot |
| Learning | – | Learning Center (concepts, formulas, viva questions) |

## IMPORTANT – how the website runs the algorithms
No Emscripten was available when this was built, so the browser runs a **JavaScript port** (`assets/js/bitbridge-core.js`) of the C code, **not WebAssembly**. The page says so. The port is verified against the native C program:
`node scripts/compare_c_js.js` (25 scenarios compared, 0 mismatches at build time).
To move to real WebAssembly later: install Emscripten, compile `src/*.c` (excluding `main.c`) with `emcc` and export the functions in `include/bitbridge.h` (wrap the structs with small flat-argument functions first).

## Build, test, run
```
make            # builds ./bitbridge (CLI) and ./test_all
make test       # runs 58 assertions
./bitbridge crc 1101011011 10011
./bitbridge arq 50 100 4 0.1 0.05 5 8 42
./bitbridge cong 1000 125 3000 10 1000
node scripts/compare_c_js.js
```
Open `index.html` directly or serve the folder statically. Deploy by uploading this folder to a GitHub Pages repository (no build step, no server).

## Simulation model (also shown in the UI)
Frame time 1 ms, one-way delay `delay`, timeout `2*delay+2` ms, independent frame-loss and ACK-loss draws from a seeded xorshift32 generator (same seed ⇒ same result). After `max_retx` retransmissions of one frame the transfer aborts and undelivered frames count as failed. Header size for metrics is fixed at 6 bytes. All results are **simulated**, not network measurements.

## Not implemented (honest list)
WebAssembly build; separate Transmission Lab (text→binary→frame pipeline animation); Flow-Control lab; Packet Inspector table; Hamming(12,8); configurable CRC polynomial for byte-wise CRC (bit-string CRC is configurable); animated step/pause/resume controls; dark mode toggle (follows OS setting only); quiz module; login/backend. Learning Center is a short summary, not full per-lab material.

## Structure
`include/` header · `src/` C modules + CLI · `tests/test_all.c` · `scripts/` · `assets/` · `docs/` · `index.html`
