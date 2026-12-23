# BitBridge
CSE 312 Data Communication Lab, section 242_D3. Team: Mohona Akter Joty, Tofayel Bhuiyan, Khandakar Fazilat. Teacher: Mayeesha Farjana.

## Run
Phone: open BitBridge-phone.html in Chrome or Safari.
Computer: `python3 -m http.server`, then open http://localhost:8000
Rebuild engine (clang + lld): `make -B`. C tests (gcc): `make test`.
BitBridge-phone.html is a ready-made copy; `make` does not regenerate it.

## Files
index.html (page), css/style.css (design), js/app.js (buttons and display),
src/crc.c (data and CRC), src/arq.c (noise, ARQ, measurements), src/lab.c (long division, bit flip), tests/test.c.

## Limits
Built with clang, not Emscripten. Long division covers CRC-8, first 32 bits. No Hamming code.
