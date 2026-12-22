/* BitBridge automated tests. Every CHECK is a real assertion; results are printed, not assumed. */
#include <stdio.h>
#include <string.h>
#include "bitbridge.h"

static int pass = 0, fail = 0;
#define CHECK(c) do { if (c) pass++; else { fail++; printf("FAIL line %d: %s\n", __LINE__, #c); } } while (0)

static void test_crc(void) {
    const uint8_t s[] = "123456789";
    CHECK(bb_crc16_ccitt(s, 9) == 0x29B1);          /* standard CRC-16/CCITT-FALSE check value */
    CHECK(bb_crc8(s, 9) == 0xF4);                   /* standard CRC-8 check value */
    char rem[BB_MAX_BITS];
    CHECK(bb_crc_bits("1101011011", "10011", rem) == 0 && !strcmp(rem, "1110"));   /* textbook example */
    CHECK(bb_crc_verify_bits("110101101111" "10", "10011") == 1);
    char cw[] = "11010110111110";
    int all = 1;
    for (size_t i = 0; i < strlen(cw); i++) { cw[i] ^= 1; if (bb_crc_verify_bits(cw, "10011") != 0) all = 0; cw[i] ^= 1; }
    CHECK(all);                                     /* every single-bit error is detected */
    CHECK(bb_crc_bits("", "10011", rem) == -1);     /* invalid input */
    CHECK(bb_crc_bits("1012", "10011", rem) == -1);
    CHECK(bb_crc_bits("1101", "00011", rem) == -1);
    CHECK(bb_crc_bits("1101", "1", rem) == -1);
}
static void test_parity_checksum(void) {
    uint8_t d[] = {0x01, 0x03};                     /* three 1-bits */
    CHECK(bb_parity_bit(d, 2, 0) == 1 && bb_parity_bit(d, 2, 1) == 0);
    CHECK(bb_parity_ok(d, 2, 1, 0) == 1 && bb_parity_ok(d, 2, 0, 0) == 0);
    d[0] ^= 1; CHECK(bb_parity_ok(d, 2, 1, 0) == 0);     /* single flip detected */
    d[1] ^= 2; CHECK(bb_parity_ok(d, 2, 1, 0) == 1);     /* double flip missed: known parity limit */
    uint8_t rfc[] = {0x00,0x01,0xf2,0x03,0xf4,0xf5,0xf6,0xf7};   /* RFC 1071 example, sum 0xddf2 */
    CHECK(bb_inet_checksum(rfc, 8) == 0x220d);
    CHECK(bb_inet_verify(rfc, 8, 0x220d) == 1);
    rfc[3] ^= 0x10; CHECK(bb_inet_verify(rfc, 8, 0x220d) == 0);
    uint8_t odd[] = {0x12, 0x34, 0x56};
    CHECK(bb_inet_verify(odd, 3, bb_inet_checksum(odd, 3)) == 1);
}
static void test_hamming(void) {
    int ok = 1;
    for (int n = 0; n < 16; n++) {
        uint8_t cw = bb_hamming74_encode((uint8_t)n); int pos = -1;
        if (bb_hamming74_decode(cw, &pos) != n || pos != 0) ok = 0;
        for (int p = 1; p <= 7; p++) {
            uint8_t bad = cw ^ (uint8_t)(1 << (p - 1));
            if (bb_hamming74_decode(bad, &pos) != n || pos != p) ok = 0;
        }
    }
    CHECK(ok);                                      /* all 16 nibbles x all 7 single-bit errors */
    uint8_t cw = bb_hamming74_encode(0xA);          /* two errors must NOT be reliably fixed */
    CHECK(bb_hamming74_decode(cw ^ 0x03, NULL) != 0xA);
}
static void test_framing(void) {
    char a[256], b[256];
    CHECK(bb_bit_stuff("0111111", a, sizeof a) == 8 && !strcmp(a, "01111101"));
    CHECK(bb_bit_stuff("1111111", a, sizeof a) >= 0 && !strcmp(a, "111110" "11"));
    const char *tests[] = {"", "0", "01111110", "1111111111", "111110111110", "0101"};
    int ok = 1;
    for (int i = 1; i < 6; i++) {
        if (bb_bit_stuff(tests[i], a, sizeof a) < 0 || bb_bit_unstuff(a, b, sizeof b) < 0 || strcmp(b, tests[i])) ok = 0;
        if (strstr(a, "01111110")) ok = 0;          /* flag must never appear in stuffed data */
    }
    CHECK(ok);
    CHECK(bb_bit_stuff("10x", a, sizeof a) == -1);
    CHECK(bb_bit_unstuff("111111", b, sizeof b) == -1);   /* 6th one after five 1s is invalid */
    uint8_t in[] = {0x41, BB_FLAG, BB_ESC, 0x42}, st[16], out[16];
    int n = bb_byte_stuff(in, 4, st, sizeof st);
    CHECK(n == 6 && st[1] == BB_ESC && st[2] == BB_FLAG && st[3] == BB_ESC && st[4] == BB_ESC);
    CHECK(bb_byte_unstuff(st, (size_t)n, out, sizeof out) == 4 && !memcmp(in, out, 4));
    uint8_t trail[] = {BB_ESC};
    CHECK(bb_byte_unstuff(trail, 1, out, sizeof out) == -1);
    uint8_t cc[8];
    CHECK(bb_charcount_frame((const uint8_t *)"abc", 3, cc, sizeof cc) == 4 && cc[0] == 4);
}
static void test_protocols(void) {
    bb_arq_cfg c = {10, 100, 4, 0, 0, 5, 8, 1};
    bb_arq_result r;
    r = bb_arq_run(BB_STOP_WAIT, &c);
    CHECK(r.valid && r.delivered == 10 && r.attempts == 10 && r.retransmissions == 0 && r.time_ms == 110);
    r = bb_arq_run(BB_GO_BACK_N, &c);
    CHECK(r.delivered == 10 && r.attempts == 10 && r.time_ms == 40);       /* 3 rounds: 4+10,4+10,2+10 */
    r = bb_arq_run(BB_SELECTIVE_REPEAT, &c);
    CHECK(r.delivered == 10 && r.attempts == 10 && r.time_ms == 40);
    bb_arq_cfg l = {200, 100, 8, 0.3, 0.2, 5, 50, 7};
    for (int p = 0; p < 3; p++) {
        bb_arq_result a = bb_arq_run((bb_protocol)p, &l), b = bb_arq_run((bb_protocol)p, &l);
        CHECK(a.delivered == 200 && a.failed == 0 && a.retransmissions > 0 && a.data_lost > 0);
        CHECK(a.attempts == b.attempts && a.time_ms == b.time_ms);          /* deterministic seed */
        CHECK(a.attempts == 200 + a.retransmissions);
    }
    bb_arq_cfg dead = {5, 100, 4, 1.0, 0, 5, 3, 1};                         /* every frame lost */
    r = bb_arq_run(BB_STOP_WAIT, &dead);
    CHECK(r.delivered == 0 && r.attempts == 4 && r.failed == 5);            /* 1 try + 3 retx, then abort */
    r = bb_arq_run(BB_GO_BACK_N, &dead); CHECK(r.delivered == 0 && r.failed == 5);
    r = bb_arq_run(BB_SELECTIVE_REPEAT, &dead); CHECK(r.delivered == 0 && r.failed == 5);
    bb_arq_cfg noack = {5, 100, 2, 0, 1.0, 5, 3, 1};                        /* all ACKs lost */
    r = bb_arq_run(BB_STOP_WAIT, &noack);
    CHECK(r.delivered == 1 && r.failed == 4);   /* receiver gets frame 0 once; sender gives up */
    bb_arq_cfg w1 = {10, 100, 1, 0.2, 0.1, 5, 30, 3};                       /* window 1 behaves like stop-and-wait */
    CHECK(bb_arq_run(BB_GO_BACK_N, &w1).attempts == bb_arq_run(BB_STOP_WAIT, &w1).attempts);
    bb_arq_cfg bad = c; bad.window = 0; CHECK(!bb_arq_run(BB_GO_BACK_N, &bad).valid);
    bad = c; bad.loss = 1.5; CHECK(!bb_arq_run(BB_STOP_WAIT, &bad).valid);
    bad = c; bad.frames = BB_MAX_FRAMES + 1; CHECK(!bb_arq_run(BB_SELECTIVE_REPEAT, &bad).valid);
    CHECK(bb_seq_space(BB_STOP_WAIT, 1) == 2 && bb_seq_space(BB_GO_BACK_N, 7) == 8 && bb_seq_space(BB_SELECTIVE_REPEAT, 4) == 8);
}
static void test_performance_congestion(void) {
    bb_arq_cfg c = {10, 100, 4, 0, 0, 5, 8, 1};
    bb_arq_result r = {1, 10, 10, 0, 0, 0, 100.0};
    bb_perf p = bb_perf_compute(&c, &r);
    CHECK(p.goodput_kbps > 79.999 && p.goodput_kbps < 80.001);              /* 10*100*8/100 */
    CHECK(p.throughput_kbps > 84.799 && p.throughput_kbps < 84.801);        /* 10*106*8/100 */
    CHECK(p.efficiency > 0.9433 && p.efficiency < 0.9434);                  /* 100/106 */
    CHECK(p.retx_rate_pct == 0 && p.loss_rate_pct == 0);
    r.valid = 0; p = bb_perf_compute(&c, &r); CHECK(p.throughput_kbps == 0);
    bb_cong_cfg lo = {1000, 125, 500, 10, 1000};                            /* service 1000 pps */
    bb_cong_result a = bb_congestion_run(&lo);
    CHECK(a.valid && a.dropped == 0 && a.arrived == 500 && a.served == 500);
    bb_cong_cfg hi = {1000, 125, 3000, 10, 1000};
    a = bb_congestion_run(&hi);
    CHECK(a.dropped > 0 && a.max_queue == 10 && a.utilization > 0.95);
    CHECK(a.arrived == a.served + a.dropped + a.final_queue);               /* packet conservation */
    bb_cong_cfg bad = lo; bad.buffer_pkts = 0; CHECK(!bb_congestion_run(&bad).valid);
}
int main(void) {
    test_crc(); test_parity_checksum(); test_hamming(); test_framing(); test_protocols(); test_performance_congestion();
    printf("passed=%d failed=%d\n", pass, fail);
    return fail ? 1 : 0;
}
