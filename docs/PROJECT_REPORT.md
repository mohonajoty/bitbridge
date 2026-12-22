# BitBridge – Project Report

## 1. Title
BitBridge: A Data Communication and Network Reliability Simulation Laboratory Using C Programming

## 2. Abstract
BitBridge teaches data-communication concepts by combining tested C implementations of error detection, error correction, framing, ARQ protocols, performance metrics and a queue-congestion model with an interactive web interface.

## 3. Problem statement
Students understand framing, error control and flow control theoretically but rarely see how a single flipped bit, a lost ACK or a full buffer changes the outcome. Static diagrams cannot show this.

## 4. Objectives
1. Implement CRC, parity, checksum, Hamming(7,4), framing and three ARQ protocols in C.
2. Let users inject errors and observe detection or correction.
3. Compare ARQ protocols with measurable, reproducible (seeded) experiments.
4. Show how arrival rate versus service rate causes queueing and drops.

## 5. Scope and limitations
Simulation only: no real sockets or real network measurement. ARQ model is round-based (see README). Congestion model is one FIFO queue. The website currently runs a JavaScript port of the C code (no WebAssembly). Modules listed as "not implemented" in the README are outside the delivered scope.

## 6. Methodology and architecture
C11 library in `src/` with one public header. A CLI (`main.c`) and tests link the same sources. The website (`index.html`, `assets/`) is static; `bitbridge-core.js` mirrors the C logic and the same RNG draw order, so equal inputs give equal outputs (checked by `scripts/compare_c_js.js`).

## 7. Algorithms
- **CRC (bit-string):** append r = deg(G) zeros; for each leading 1, XOR the generator; last r bits are the CRC. Receiver divides the codeword; zero remainder = accepted. Time O(n·r). Example: data 1101011011, G 10011 → CRC 1110, codeword 11010110111110.
- **CRC-8 (poly 0x07, init 0) / CRC-16-CCITT (poly 0x1021, init 0xFFFF):** bytewise shift-XOR; check values for "123456789" are 0xF4 and 0x29B1.
- **Parity:** even/odd count of 1 bits; detects odd numbers of flips only.
- **Internet checksum (RFC 1071):** 16-bit one's-complement sum with carry wrap, then complement; verification sum with checksum = 0xFFFF.
- **Hamming(7,4):** positions P1 P2 D1 P4 D2 D3 D4; syndrome = 4·S4+2·S2+S1 = position of the single wrong bit. Two errors are miscorrected.
- **Bit stuffing:** insert 0 after five consecutive 1s; flag 01111110. **Byte stuffing:** ESC before FLAG/ESC.
- **Stop-and-Wait:** one frame, wait for ACK, retransmit on timeout. **Go-Back-N:** window W, receiver accepts in order only, cumulative ACK, resend from base. **Selective Repeat:** receiver buffers, individual ACKs, resend only unacknowledged frames. Minimum sequence space: 2, W+1, 2W.
- **Metrics:** throughput = delivered·(payload+6)·8 / time (kbit/s); goodput = delivered·payload·8 / time; efficiency = delivered·payload / (attempts·(payload+6)); retransmission rate = retx / original sends; loss rate = lost / attempts.
- **Congestion:** per ms, arrivals join the queue or are dropped when full; the link serves `bandwidth/(8·packet)` packets/s. Average delay = average queue / throughput (Little's law).

## 8. Testing
`tests/test_all.c` – 58 assertions: CRC check values and textbook example, all single-bit errors detected, invalid input, parity (including the known two-flip miss), RFC 1071 example, all 16 nibbles × 7 single-bit Hamming errors, double-error miscorrection, stuffing round trips and flag-absence, ARQ no-loss exact timings, determinism, total-loss and total-ACK-loss cases, window-1 equivalence, invalid configs, performance formulas by hand calculation, congestion packet conservation. Run `make test`; see `docs/test_report.md` for the output captured at build time.

## 9. Requirements
Hardware: any computer with a browser. Software: gcc/clang (C11) and make for native build; Node.js only for the comparison script; Emscripten only for a future WebAssembly build.

## 10. Future work
WebAssembly build, Transmission/Flow-Control/Packet-Inspector labs, Hamming(12,8), animated step controls, quiz module, full per-lab learning material.

## 11. References (real, standard sources)
- A. S. Tanenbaum and D. J. Wetherall, *Computer Networks*.
- B. A. Forouzan, *Data Communications and Networking*.
- R. Braden, D. Borman, C. Partridge, RFC 1071 – Computing the Internet Checksum.
