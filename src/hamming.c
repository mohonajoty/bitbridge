/* Hamming(7,4): positions 1..7 = P1 P2 D1 P4 D2 D3 D4. Corrects any SINGLE-bit error. */
#include "bitbridge.h"

static int bitat(uint8_t cw, int pos) { return (cw >> (pos - 1)) & 1; }

uint8_t bb_hamming74_encode(uint8_t nib) {
    int d1 = (nib >> 3) & 1, d2 = (nib >> 2) & 1, d3 = (nib >> 1) & 1, d4 = nib & 1;
    int p1 = d1 ^ d2 ^ d4, p2 = d1 ^ d3 ^ d4, p4 = d2 ^ d3 ^ d4;
    int pos[8] = {0, p1, p2, d1, p4, d2, d3, d4};
    uint8_t cw = 0;
    for (int p = 1; p <= 7; p++) cw |= (uint8_t)(pos[p] << (p - 1));
    return cw;
}

uint8_t bb_hamming74_decode(uint8_t cw, int *error_pos) {
    int s1 = bitat(cw,1) ^ bitat(cw,3) ^ bitat(cw,5) ^ bitat(cw,7);
    int s2 = bitat(cw,2) ^ bitat(cw,3) ^ bitat(cw,6) ^ bitat(cw,7);
    int s4 = bitat(cw,4) ^ bitat(cw,5) ^ bitat(cw,6) ^ bitat(cw,7);
    int syndrome = s1 + 2 * s2 + 4 * s4;           /* = position of the wrong bit */
    if (error_pos) *error_pos = syndrome;
    if (syndrome) cw ^= (uint8_t)(1 << (syndrome - 1));
    return (uint8_t)((bitat(cw,3) << 3) | (bitat(cw,5) << 2) | (bitat(cw,6) << 1) | bitat(cw,7));
}
