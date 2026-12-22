/* Performance formulas and a discrete congestion (single FIFO queue) simulation. */
#include <string.h>
#include "bitbridge.h"

/* throughput = delivered*(payload+header)*8 / time   [bits/ms = kbit/s]
 * goodput    = delivered*payload*8 / time            [kbit/s]
 * efficiency = delivered*payload / (attempts*(payload+header))
 * retx rate  = retransmissions / original transmissions * 100
 * loss rate  = frames lost in the channel / attempts * 100 */
bb_perf bb_perf_compute(const bb_arq_cfg *c, const bb_arq_result *r) {
    bb_perf p; memset(&p, 0, sizeof p);
    if (!c || !r || !r->valid || r->time_ms <= 0 || r->attempts <= 0) return p;
    double frame = c->payload_bytes + BB_HEADER_BYTES;
    int originals = r->attempts - r->retransmissions;
    p.throughput_kbps = r->delivered * frame * 8.0 / r->time_ms;
    p.goodput_kbps = r->delivered * (double)c->payload_bytes * 8.0 / r->time_ms;
    p.efficiency = r->delivered * (double)c->payload_bytes / (r->attempts * frame);
    p.retx_rate_pct = originals > 0 ? 100.0 * r->retransmissions / originals : 0;
    p.loss_rate_pct = 100.0 * r->data_lost / r->attempts;
    return p;
}

bb_cong_result bb_congestion_run(const bb_cong_cfg *c) {
    bb_cong_result R; memset(&R, 0, sizeof R);
    if (!c || c->bandwidth_kbps <= 0 || c->bandwidth_kbps > 1e7 || c->packet_bytes < 1 || c->packet_bytes > 9000
        || c->arrival_pps <= 0 || c->arrival_pps > 1e5 || c->buffer_pkts < 1 || c->buffer_pkts > 10000
        || c->duration_ms < 1 || c->duration_ms > 60000) return R;
    R.valid = 1;
    R.service_pps = c->bandwidth_kbps * 1000.0 / (8.0 * c->packet_bytes);
    double ra = c->arrival_pps / 1000.0, rs = R.service_pps / 1000.0, aa = 0, sa = 0;
    long q = 0, qsum = 0;
    for (int t = 0; t < c->duration_ms; t++) {
        aa += ra;
        while (aa >= 1.0) { aa -= 1.0; R.arrived++; if (q < c->buffer_pkts) q++; else R.dropped++; }
        if (q > R.max_queue) R.max_queue = (int)q;       /* peak occupancy, before service */
        sa += rs;
        while (sa >= 1.0 && q > 0) { sa -= 1.0; q--; R.served++; }
        if (q == 0 && sa > 1.0) sa = 1.0;                /* idle link does not bank credit */
        qsum += q;
    }
    R.final_queue = (int)q;
    R.avg_queue = (double)qsum / c->duration_ms;
    double cap = R.service_pps * c->duration_ms / 1000.0;
    R.utilization = cap > 0 ? (R.served / cap > 1 ? 1 : R.served / cap) : 0;
    R.drop_pct = R.arrived ? 100.0 * R.dropped / R.arrived : 0;
    R.avg_delay_ms = R.served ? R.avg_queue / ((double)R.served / c->duration_ms) : 0;  /* Little's law */
    return R;
}
