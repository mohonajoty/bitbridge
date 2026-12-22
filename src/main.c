/* BitBridge command-line front end for the C algorithms. */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "bitbridge.h"

static const char *NAMES[] = {"StopAndWait", "GoBackN", "SelectiveRepeat"};

int main(int argc, char **argv) {
    if (argc >= 4 && !strcmp(argv[1], "crc")) {
        char rem[BB_MAX_BITS];
        if (bb_crc_bits(argv[2], argv[3], rem)) { fprintf(stderr, "invalid bit strings\n"); return 1; }
        printf("remainder=%s\ncodeword=%s%s\n", rem, argv[2], rem);
        return 0;
    }
    if (argc >= 3 && !strcmp(argv[1], "hamming")) {
        int n = atoi(argv[2]);
        if (n < 0 || n > 15) { fprintf(stderr, "nibble must be 0..15\n"); return 1; }
        uint8_t cw = bb_hamming74_encode((uint8_t)n);
        printf("codeword(pos1..7)=");
        for (int p = 1; p <= 7; p++) printf("%d", (cw >> (p - 1)) & 1);
        printf("\n");
        return 0;
    }
    if (argc >= 10 && !strcmp(argv[1], "arq")) {   /* arq FRAMES PAYLOAD WINDOW LOSS ACKLOSS DELAY RETX SEED */
        bb_arq_cfg c = { atoi(argv[2]), atoi(argv[3]), atoi(argv[4]), atof(argv[5]), atof(argv[6]),
                         atoi(argv[7]), atoi(argv[8]), (uint32_t)strtoul(argv[9], NULL, 10) };
        for (int p = 0; p < 3; p++) {
            bb_arq_result r = bb_arq_run((bb_protocol)p, &c);
            if (!r.valid) { fprintf(stderr, "invalid configuration\n"); return 1; }
            bb_perf f = bb_perf_compute(&c, &r);
            printf("%s attempts=%d delivered=%d retx=%d failed=%d lost=%d time=%.0f thr=%.3f good=%.3f eff=%.4f\n",
                   NAMES[p], r.attempts, r.delivered, r.retransmissions, r.failed, r.data_lost, r.time_ms,
                   f.throughput_kbps, f.goodput_kbps, f.efficiency);
        }
        return 0;
    }
    if (argc >= 7 && !strcmp(argv[1], "cong")) {   /* cong BW_KBPS PKT_BYTES ARRIVAL_PPS BUFFER DURATION_MS */
        bb_cong_cfg c = { atof(argv[2]), atoi(argv[3]), atof(argv[4]), atoi(argv[5]), atoi(argv[6]) };
        bb_cong_result r = bb_congestion_run(&c);
        if (!r.valid) { fprintf(stderr, "invalid configuration\n"); return 1; }
        printf("arrived=%ld served=%ld dropped=%ld maxq=%d finalq=%d avgq=%.4f util=%.4f drop=%.3f delay=%.4f\n",
               r.arrived, r.served, r.dropped, r.max_queue, r.final_queue, r.avg_queue, r.utilization, r.drop_pct, r.avg_delay_ms);
        return 0;
    }
    puts("usage:\n  bitbridge crc DATA GEN\n  bitbridge hamming NIBBLE(0-15)\n"
         "  bitbridge arq FRAMES PAYLOAD WINDOW LOSS ACKLOSS DELAY RETX SEED\n"
         "  bitbridge cong BW_KBPS PKT_BYTES ARRIVAL_PPS BUFFER DURATION_MS");
    return 1;
}
