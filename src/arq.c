#include "bitbridge.h"
#define RATE 1000.0   /* bits per second */
#define PROP 0.010    /* one-way delay, s */
#define TIMEOUT 0.200 /* s */
#define ACKBITS 8
static unsigned state;
static int crc_width;
static char delivered_bits[MAXBITS+1], delivered_text[MAXBITS/8+1];
static int ev[MAXEV][6]; /* frame, seq, attempt, flips, outcome, duplicate */
static char sent[MAXEV][100], got[MAXEV][100];
static double m[12];
static double total[4]; /* runs, attempts, corrupted, retransmissions */
static double random01(void){ /* xorshift32 */
  state^=state<<13; state^=state>>17; state^=state<<5;
  return state/4294967296.0;
}
/* outcome: 0 ACK received, 1 frame rejected, 2 ACK lost, 3 ACK corrupted */
int run_stop_wait_arq(int fsize,int type,double noise,double loss,double bad,int retry,unsigned seed){
  int n=0; while(data[n]) n++;
  if(!n||fsize<8||fsize>64||type<0||type>2||retry<0||retry>10) return -1;
  int frames=(n+fsize-1)/fsize, w=type==0?8:type==1?16:32;
  int count=0, expected=0, attempts=0, txbits=0, flips=0, corrupt=0;
  int delivered=0, payload=0, retrans=0, undetected=0, acked=0;
  double t=0;
  state=seed?seed:1;
  crc_width=w;
  delivered_bits[0]=0;
  for(int f=0;f<frames;f++){
    int len=n-f*fsize<fsize?n-f*fsize:fsize, seq=f%2, L=1+len+w;
    char frame[100];
    frame[0]='0'+seq;
    for(int i=0;i<len;i++) frame[1+i]=data[f*fsize+i];
    unsigned crc=calculate_crc(frame,1+len,type,0);
    for(int i=0;i<w;i++) frame[1+len+i]='0'+((crc>>(w-1-i))&1u);
    for(int a=0;a<=retry;a++){
      char *s=sent[count], *r=got[count];
      int k=0, out, dup=0;
      for(int i=0;i<L;i++){
        int flip=random01()<noise;
        s[i]=frame[i]; r[i]=flip?(frame[i]=='0'?'1':'0'):frame[i]; k+=flip;
      }
      s[L]=r[L]=0;
      attempts++; txbits+=L; flips+=k; if(a) retrans++; if(k) corrupt++;
      t+=L/RATE+PROP;
      unsigned rc=0; for(int i=0;i<w;i++) rc=(rc<<1)|(r[1+len+i]-'0');
      if(rc!=calculate_crc(r,1+len,type,0)) out=1;
      else{
        if(r[0]-'0'==expected){ /* new frame: deliver once */
          for(int i=0;i<len;i++) delivered_bits[payload+i]=r[1+i];
          delivered_bits[payload+len]=0;
          delivered++; payload+=len; expected^=1; if(k) undetected++;
        } else dup=1;
        if(random01()<loss) out=2; else if(random01()<bad) out=3; else out=0;
      }
      t+= out==0 ? ACKBITS/RATE+PROP : TIMEOUT;
      int *e=ev[count++];
      e[0]=f+1; e[1]=seq; e[2]=a+1; e[3]=k; e[4]=out; e[5]=dup;
      if(out==0){acked++;break;}
    }
    if(acked!=f+1) break; /* retry limit reached: stop */
  }
  m[0]=attempts; m[1]=txbits?(double)flips/txbits:0; m[2]=(double)corrupt/attempts;
  m[3]=txbits/t; m[4]=payload/t; m[5]=(double)retrans/attempts;
  m[6]=100.0*delivered/frames; m[7]=100.0*payload/txbits; m[8]=t;
  m[9]=retrans; m[10]=undetected; m[11]=acked==frames;
  total[0]++; total[1]+=attempts; total[2]+=corrupt; total[3]+=retrans;
  return count;
}
char *received_bits(void){return delivered_bits;}
/* binary to text: every 8 delivered bits make one character */
char *received_text(void){
  int c=0;
  for(int i=0;delivered_bits[i];){
    int v=0,k=0;
    for(;k<8&&delivered_bits[i];k++) v=v*2+(delivered_bits[i++]-'0');
    if(k==8) delivered_text[c++]=(v>=32&&v<127)?v:'?';
  }
  delivered_text[c]=0; return delivered_text;
}
/* the letters inside one event's frame, before or after noise */
char *event_text(int i,int received){
  static char out[9]; char *f=received?got[i]:sent[i];
  int len=0,c=0; while(f[len]) len++;
  len-=1+crc_width; /* remove sequence bit and CRC */
  for(int b=0;b+8<=len;b+=8){
    int v=0; for(int k=0;k<8;k++) v=v*2+(f[1+b+k]-'0');
    out[c++]=(v>=32&&v<127)?v:'?';
  }
  out[c]=0; return out;
}
double totals(int i){return total[i];}
double metric(int i){return m[i];}
int *event(int i){return ev[i];}
char *event_bits(int i,int received){return received?got[i]:sent[i];}
