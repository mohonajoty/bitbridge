/* CRC: byte-wise CRC-8 / CRC-16-CCITT and textbook bit-string polynomial division. */
#include <string.h>
#include "bitbridge.h"

static int is_bits(const char *s) {
    if (!s || !*s) return 0;
    for (; *s; s++) if (*s != '0' && *s != '1') return 0;
    return 1;
}

uint8_t bb_crc8(const uint8_t *d, size_t n) {
    uint8_t c = 0;
    for (size_t i = 0; i < n; i++) {
        c ^= d[i];
        for (int b = 0; b < 8; b++) c = (c & 0x80) ? (uint8_t)((c << 1) ^ 0x07) : (uint8_t)(c << 1);
    }
    return c;
}

uint16_t bb_crc16_ccitt(const uint8_t *d, size_t n) {
    uint16_t c = 0xFFFF;
    for (size_t i = 0; i < n; i++) {
        c ^= (uint16_t)((uint16_t)d[i] << 8);
        for (int b = 0; b < 8; b++) c = (c & 0x8000) ? (uint16_t)((c << 1) ^ 0x1021) : (uint16_t)(c << 1);
    }
    return c;
}

/* Append (g-1) zeros, then XOR-divide by the generator; the last g-1 bits are the CRC. */
int bb_crc_bits(const char *data, const char *gen, char *rem_out) {
    if (!is_bits(data) || !is_bits(gen) || !rem_out) return -1;
    size_t n = strlen(data), g = strlen(gen);
    if (g < 2 || gen[0] != '1' || n + g > BB_MAX_BITS) return -1;
    char buf[BB_MAX_BITS];
    memcpy(buf, data, n);
    memset(buf + n, '0', g - 1);
    for (size_t i = 0; i < n; i++)
        if (buf[i] == '1')
            for (size_t j = 0; j < g; j++) buf[i + j] = (buf[i + j] == gen[j]) ? '0' : '1';
    memcpy(rem_out, buf + n, g - 1);
    rem_out[g - 1] = '\0';
    return 0;
}

/* Receiver: divide the whole codeword; remainder must be all zeros. */
int bb_crc_verify_bits(const char *cw, const char *gen) {
    if (!is_bits(cw) || !is_bits(gen)) return -1;
    size_t n = strlen(cw), g = strlen(gen);
    if (g < 2 || gen[0] != '1' || n < g || n > BB_MAX_BITS) return -1;
    char buf[BB_MAX_BITS];
    memcpy(buf, cw, n);
    for (size_t i = 0; i + g <= n; i++)
        if (buf[i] == '1')
            for (size_t j = 0; j < g; j++) buf[i + j] = (buf[i + j] == gen[j]) ? '0' : '1';
    for (size_t i = n - g + 1; i < n; i++) if (buf[i] != '0') return 0;
    return 1;
}
