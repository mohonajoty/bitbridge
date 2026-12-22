/* Parity bit and RFC 1071 Internet checksum. */
#include "bitbridge.h"

static int count_ones(const uint8_t *d, size_t n) {
    int ones = 0;
    for (size_t i = 0; i < n; i++) for (int b = 0; b < 8; b++) ones += (d[i] >> b) & 1;
    return ones;
}
int bb_parity_bit(const uint8_t *d, size_t n, int odd) {
    int ones = count_ones(d, n) % 2;
    return odd ? !ones : ones;
}
int bb_parity_ok(const uint8_t *d, size_t n, int parity, int odd) {
    int total = (count_ones(d, n) + (parity & 1)) % 2;
    return odd ? total == 1 : total == 0;
}

static uint32_t fold(uint32_t s) {
    while (s >> 16) s = (s & 0xFFFF) + (s >> 16);   /* one's-complement carry wrap */
    return s;
}
static uint32_t word_sum(const uint8_t *d, size_t n) {
    uint32_t s = 0;
    for (size_t i = 0; i < n; i += 2) s += (uint32_t)(d[i] << 8) | (i + 1 < n ? d[i + 1] : 0);
    return fold(s);
}
uint16_t bb_inet_checksum(const uint8_t *d, size_t n) { return (uint16_t)(~word_sum(d, n) & 0xFFFF); }
int bb_inet_verify(const uint8_t *d, size_t n, uint16_t checksum) {
    return fold(word_sum(d, n) + checksum) == 0xFFFF;
}
