#define MAXBITS 512
#define MAXEV 704
extern char input[MAXBITS+2], data[MAXBITS+1];
extern int trace[128][4];
int text_to_binary(void);
int use_binary(void);
unsigned calculate_crc(const char *bits,int n,int type,int record);
int run_stop_wait_arq(int fsize,int type,double noise,double loss,double bad,int retry,unsigned seed);
double metric(int i);
double totals(int i);
char *event_text(int i,int received);
char *received_bits(void);
char *received_text(void);
int *event(int i);
char *event_bits(int i,int received);
