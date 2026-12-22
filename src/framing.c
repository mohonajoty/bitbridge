/* Framing: bit stuffing (flag 01111110), byte stuffing (FLAG/ESC), character count. */
#include <string.h>
#include "bitbridge.h"

int bb_bit_stuff(const char *in, char *out, size_t cap) {
    size_t o = 0; int ones = 0;
    if (!in || !out) return -1;
    for (size_t i = 0; in[i]; i++) {
        if (in[i] != '0' && in[i] != '1') return -1;
        if (o + 3 >= cap) return -1;
        out[o++] = in[i];
        if (in[i] == '1') { if (++ones == 5) { out[o++] = '0'; ones = 0; } } else ones = 0;
    }
    out[o] = '\0';
    return (int)o;
}
int bb_bit_unstuff(const char *in, char *out, size_t cap) {
    size_t o = 0; int ones = 0;
    if (!in || !out) return -1;
    for (size_t i = 0; in[i]; i++) {
        if (in[i] != '0' && in[i] != '1') return -1;
        if (o + 2 >= cap) return -1;
        if (ones == 5) {                    /* this bit must be the stuffed 0 */
            if (in[i] != '0') return -1;
            ones = 0; continue;
        }
        out[o++] = in[i];
        ones = (in[i] == '1') ? ones + 1 : 0;
    }
    out[o] = '\0';
    return (int)o;
}
int bb_byte_stuff(const uint8_t *in, size_t n, uint8_t *out, size_t cap) {
    size_t o = 0;
    for (size_t i = 0; i < n; i++) {
        if (o + 2 > cap) return -1;
        if (in[i] == BB_FLAG || in[i] == BB_ESC) out[o++] = BB_ESC;
        out[o++] = in[i];
    }
    return (int)o;
}
int bb_byte_unstuff(const uint8_t *in, size_t n, uint8_t *out, size_t cap) {
    size_t o = 0;
    for (size_t i = 0; i < n; i++) {
        if (in[i] == BB_ESC) { if (++i >= n) return -1; }
        if (o + 1 > cap) return -1;
        out[o++] = in[i];
    }
    return (int)o;
}
int bb_charcount_frame(const uint8_t *p, size_t n, uint8_t *out, size_t cap) {
    if (n > 254 || cap < n + 1) return -1;
    out[0] = (uint8_t)(n + 1);              /* count includes the count byte itself */
    memcpy(out + 1, p, n);
    return (int)(n + 1);
}
