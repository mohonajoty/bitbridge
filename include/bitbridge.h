/* BitBridge - Data Communication algorithms in C11 (public API) */
#ifndef BITBRIDGE_H
#define BITBRIDGE_H
#include <stddef.h>
#include <stdint.h>

#define BB_MAX_BITS 1024
#define BB_MAX_FRAMES 1000
#define BB_HEADER_BYTES 6   /* assumed frame header+trailer size used in metrics */
#define BB_FLAG 0x7E
#define BB_ESC  0x7D

/* ---- Error detection ---- */
uint8_t  bb_crc8(const uint8_t *d, size_t n);            /* poly 0x07, init 0   */
uint16_t bb_crc16_ccitt(const uint8_t *d, size_t n);     /* poly 0x1021, init FFFF */
int bb_crc_bits(const char *data, const char *gen, char *rem_out);  /* 0 ok, -1 bad input */
int bb_crc_verify_bits(const char *codeword, const char *gen);      /* 1 valid, 0 corrupted, -1 bad input */
int bb_parity_bit(const uint8_t *d, size_t n, int odd);
int bb_parity_ok(const uint8_t *d, size_t n, int parity, int odd);
uint16_t bb_inet_checksum(const uint8_t *d, size_t n);
int bb_inet_verify(const uint8_t *d, size_t n, uint16_t checksum);

/* ---- Error correction: Hamming(7,4); codeword bit (pos-1) holds position pos ---- */
uint8_t bb_hamming74_encode(uint8_t nibble);
uint8_t bb_hamming74_decode(uint8_t codeword, int *error_pos);  /* error_pos 0 = none */

/* ---- Framing ---- */
int bb_bit_stuff(const char *in, char *out, size_t cap);     /* length or -1 */
int bb_bit_unstuff(const char *in, char *out, size_t cap);
int bb_byte_stuff(const uint8_t *in, size_t n, uint8_t *out, size_t cap);
int bb_byte_unstuff(const uint8_t *in, size_t n, uint8_t *out, size_t cap);
int bb_charcount_frame(const uint8_t *payload, size_t n, uint8_t *out, size_t cap);

/* ---- ARQ protocols (discrete, seeded simulation; 1 ms frame time) ---- */
typedef enum { BB_STOP_WAIT = 0, BB_GO_BACK_N = 1, BB_SELECTIVE_REPEAT = 2 } bb_protocol;
typedef struct {
    int frames, payload_bytes, window;
    double loss, ack_loss;
    int delay_ms, max_retx;
    uint32_t seed;
} bb_arq_cfg;
typedef struct {
    int valid, attempts, delivered, retransmissions, failed, data_lost;
    double time_ms;
} bb_arq_result;
bb_arq_result bb_arq_run(bb_protocol p, const bb_arq_cfg *cfg);
int bb_seq_space(bb_protocol p, int window);  /* minimum distinct sequence numbers */

/* ---- Performance ---- */
typedef struct { double throughput_kbps, goodput_kbps, efficiency, retx_rate_pct, loss_rate_pct; } bb_perf;
bb_perf bb_perf_compute(const bb_arq_cfg *cfg, const bb_arq_result *r);

/* ---- Congestion (single queue, discrete 1 ms ticks) ---- */
typedef struct { double bandwidth_kbps; int packet_bytes; double arrival_pps; int buffer_pkts; int duration_ms; } bb_cong_cfg;
typedef struct {
    int valid, max_queue, final_queue;
    long arrived, served, dropped;
    double service_pps, avg_queue, utilization, drop_pct, avg_delay_ms;
} bb_cong_result;
bb_cong_result bb_congestion_run(const bb_cong_cfg *cfg);
#endif
