#include "bitbridge.h"
char input[MAXBITS+2], data[MAXBITS+1];
int trace[128][4]; /* input bit, register before, XOR used, register after */

/* ASCII text in input[] -> bits in data[]. Returns bit count, -1 if invalid. */
int text_to_binary(void){
  int n=0;
  for(int i=0;input[i];i++){
    if(n+8>MAXBITS || (unsigned char)input[i]>127) return -1;
    for(int b=7;b>=0;b--) data[n++]='0'+((input[i]>>b)&1);
  }
  data[n]=0; return n?n:-1;
}
int use_binary(void){
  int n=0;
  for(;input[n];n++){
    if(n>=MAXBITS||(input[n]!='0'&&input[n]!='1')) return -1;
    data[n]=input[n];
  }
  data[n]=0; return n?n:-1;
}
static unsigned reflect(unsigned v,int w){
  unsigned r=0; for(int i=0;i<w;i++) r|=((v>>i)&1u)<<(w-1-i); return r;
}
/* type 0: CRC-8 (07), 1: CRC-16/CCITT-FALSE (1021), 2: CRC-32 (reflected, 04C11DB7) */
unsigned calculate_crc(const char *bits,int n,int type,int record){
  int w=type==0?8:type==1?16:32;
  unsigned poly=type==0?0x07:type==1?0x1021:0x04C11DB7u;
  unsigned mask=w==32?0xFFFFFFFFu:(1u<<w)-1;
  unsigned reg=type==0?0:mask;
  for(int i=0;i<n;i++){
    int j=i;
    if(type==2){ /* each byte enters least significant bit first */
      int start=i-i%8, len=n-start<8?n-start:8;
      j=start+len-1-i%8;
    }
    unsigned bit=bits[j]-'0', before=reg;
    unsigned x=((reg>>(w-1))&1u)^bit;
    reg=(reg<<1)&mask;
    if(x) reg^=poly;
    if(record&&i<128){trace[i][0]=bit;trace[i][1]=before;trace[i][2]=x;trace[i][3]=reg;}
  }
  return type==2?reflect(reg,32)^mask:reg;
}
