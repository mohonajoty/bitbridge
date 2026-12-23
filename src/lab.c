#include "bitbridge.h"
static char work[41], rows[32][41], frame[100];
/* CRC-8 long division: append 8 zeros, XOR with 100000111 wherever the leading bit is 1 */
int long_division(void){
  const char *gen="100000111";
  int n=0; while(n<32 && data[n]) { work[n]=data[n]; n++; }
  for(int i=n;i<n+8;i++) work[i]='0';
  work[n+8]=0;
  for(int i=0;i<n;i++){
    if(work[i]=='1') for(int j=0;j<9;j++) work[i+j]= work[i+j]==gen[j]?'0':'1';
    for(int j=0;j<=n+8;j++) rows[i][j]=work[j];
  }
  return n;
}
char *division_row(int i){ return rows[i]; }
/* Bit flip lab: copy the first sent frame, then the user damages it */
void lab_load(void){
  char *s=event_bits(0,0); int i=0;
  for(;s[i];i++) frame[i]=s[i];
  frame[i]=0;
}
char *lab_bits(void){ return frame; }
void lab_flip(int i){ frame[i]=frame[i]=='0'?'1':'0'; }
/* 1 = receiver accepts, 0 = receiver rejects */
int lab_check(int type){
  int w=type==0?8:type==1?16:32, len=0; while(frame[len]) len++;
  unsigned rc=0;
  for(int i=len-w;i<len;i++) rc=(rc<<1)|(frame[i]-'0');
  return rc==calculate_crc(frame,len-w,type,0);
}
/* 0 = CRC the receiver calculates from the data, 1 = CRC that arrived */
unsigned lab_crc(int type,int arrived){
  int w=type==0?8:type==1?16:32, len=0; while(frame[len]) len++;
  if(!arrived) return calculate_crc(frame,len-w,type,0);
  unsigned rc=0;
  for(int i=len-w;i<len;i++) rc=(rc<<1)|(frame[i]-'0');
  return rc;
}
