/*
 * ARQ simulation model (all times in ms, integer arithmetic):
 *  - sending one frame takes 1 ms; one-way delay = delay_ms; ACK path adds 2*delay_ms
 *  - timeout = 2*delay_ms + 2
 *  - data loss and ACK loss are independent draws from a seeded xorshift32 generator
 *  - after max_retx retransmissions of the same frame the sender aborts the transfer;
 *    "failed" = frames never delivered. Sequence numbers are absolute indices here;
 *    bb_seq_space() gives the minimum sequence space a real implementation needs.
 */
#include <string.h>
#include "bitbridge.h"

typedef struct { uint32_t s; } rng_t;
static double rnd(rng_t *r) {
    uint32_t x = r->s;
    x ^= x << 13; x ^= x >> 17; x ^= x << 5;
    r->s = x;
    return x / 4294967296.0;
}
static int cfg_ok(const bb_arq_cfg *c) {
    return c && c->frames >= 1 && c->frames <= BB_MAX_FRAMES && c->payload_bytes >= 1 && c->payload_bytes <= 1500
        && c->window >= 1 && c->window <= 64 && c->loss >= 0 && c->loss <= 1 && c->ack_loss >= 0 && c->ack_loss <= 1
        && c->delay_ms >= 0 && c->delay_ms <= 10000 && c->max_retx >= 0 && c->max_retx <= 100;
}

static bb_arq_result stop_and_wait(const bb_arq_cfg *c) {
    bb_arq_result R; memset(&R, 0, sizeof R); R.valid = 1;
    rng_t r = { c->seed ? c->seed : 2463534242u };
    int timeout = 2 * c->delay_ms + 2;
    for (int f = 0; f < c->frames; f++) {
        int tries = 0, got = 0, acked = 0;
        while (tries <= c->max_retx) {
            tries++; R.attempts++; if (tries > 1) R.retransmissions++;
            R.time_ms += 1;
            if (rnd(&r) < c->loss) { R.data_lost++; R.time_ms += timeout; continue; }
            if (!got) { got = 1; R.delivered++; }
            if (rnd(&r) < c->ack_loss) { R.time_ms += timeout; continue; }
            R.time_ms += 2 * c->delay_ms; acked = 1; break;
        }
        if (!acked) break;
    }
    R.failed = c->frames - R.delivered;
    return R;
}

static bb_arq_result go_back_n(const bb_arq_cfg *c) {
    bb_arq_result R; memset(&R, 0, sizeof R); R.valid = 1;
    rng_t r = { c->seed ? c->seed : 2463534242u };
    int tries[BB_MAX_FRAMES] = {0};
    int timeout = 2 * c->delay_ms + 2, base = 0, rcv = 0;
    while (base < c->frames) {
        int end = base + c->window; if (end > c->frames) end = c->frames;
        int last_ack = -1, sent = 0;
        for (int i = base; i < end; i++) {
            sent++; R.attempts++; if (tries[i] > 0) R.retransmissions++;
            tries[i]++;
            if (rnd(&r) < c->loss) { R.data_lost++; continue; }
            if (i > rcv) continue;                      /* out of order: receiver discards */
            if (i == rcv) { rcv++; R.delivered++; }     /* in order: accept */
            if (rnd(&r) >= c->ack_loss && i > last_ack) last_ack = i;   /* cumulative ACK */
        }
        int nb = (last_ack >= base) ? last_ack + 1 : base;
        R.time_ms += sent + ((nb == end) ? 2 * c->delay_ms : timeout);
        if (nb == base && tries[base] > c->max_retx) break;
        base = nb;
    }
    R.failed = c->frames - R.delivered;
    return R;
}

static bb_arq_result selective_repeat(const bb_arq_cfg *c) {
    bb_arq_result R; memset(&R, 0, sizeof R); R.valid = 1;
    rng_t r = { c->seed ? c->seed : 2463534242u };
    int tries[BB_MAX_FRAMES] = {0}, acked[BB_MAX_FRAMES] = {0}, rcvd[BB_MAX_FRAMES] = {0};
    int timeout = 2 * c->delay_ms + 2, base = 0;
    while (base < c->frames) {
        int end = base + c->window; if (end > c->frames) end = c->frames;
        int sent = 0, allok = 1, giveup = 0;
        for (int i = base; i < end; i++) {
            if (acked[i]) continue;
            sent++; R.attempts++; if (tries[i] > 0) R.retransmissions++;
            tries[i]++;
            if (rnd(&r) < c->loss) { R.data_lost++; allok = 0; continue; }
            if (!rcvd[i]) { rcvd[i] = 1; R.delivered++; }      /* buffered, even if out of order */
            if (rnd(&r) < c->ack_loss) { allok = 0; continue; }
            acked[i] = 1;                                       /* individual ACK */
        }
        R.time_ms += sent + (allok ? 2 * c->delay_ms : timeout);
        while (base < c->frames && acked[base]) base++;          /* slide window */
        for (int i = base; i < end; i++) if (!acked[i] && tries[i] > c->max_retx) giveup = 1;
        if (giveup) break;
    }
    R.failed = c->frames - R.delivered;
    return R;
}

bb_arq_result bb_arq_run(bb_protocol p, const bb_arq_cfg *c) {
    bb_arq_result bad; memset(&bad, 0, sizeof bad);
    if (!cfg_ok(c)) return bad;
    if (p == BB_STOP_WAIT) return stop_and_wait(c);
    if (p == BB_GO_BACK_N) return go_back_n(c);
    if (p == BB_SELECTIVE_REPEAT) return selective_repeat(c);
    return bad;
}

int bb_seq_space(bb_protocol p, int w) {
    if (w < 1) return -1;
    if (p == BB_STOP_WAIT) return 2;
    if (p == BB_GO_BACK_N) return w + 1;
    if (p == BB_SELECTIVE_REPEAT) return 2 * w;
    return -1;
}
