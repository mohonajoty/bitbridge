#include <assert.h>
#include <stdio.h>
#include <string.h>
#include "../src/bitbridge.h"
int main(void){
  strcpy(input,"123456789"); assert(text_to_binary()==72);
  assert(calculate_crc(data,72,0,0)==0xF4);
  assert(calculate_crc(data,72,1,0)==0x29B1);
  assert(calculate_crc(data,72,2,0)==0xCBF43926u);
  strcpy(input,"ABC"); text_to_binary(); assert(!strcmp(data,"010000010100001001000011"));
  assert(run_stop_wait_arq(8,0,0,0,0,3,1)==3 && metric(1)==0 && metric(9)==0 && metric(11)==1);
  run_stop_wait_arq(8,0,1,0,0,2,1); assert(metric(1)==1 && metric(0)==3 && metric(6)==0);
  assert(run_stop_wait_arq(8,0,0,1,0,2,1)==3 && event(1)[5]==1 && metric(6)>33 && metric(6)<34);
  int a=run_stop_wait_arq(8,1,.05,.2,.1,5,7); double x=metric(4);
  assert(run_stop_wait_arq(8,1,.05,.2,.1,5,7)==a && metric(4)==x);
  strcpy(input,"012"); assert(use_binary()==-1);
  puts("All tests passed");
}
/* long division and bit flip lab */
int long_division(void); char *division_row(int); void lab_load(void),lab_flip(int); int lab_check(int);
__attribute__((destructor)) static void lab_test(void){
  strcpy(input,"ABCD"); text_to_binary();
  int n=long_division(); unsigned r=0;
  for(int i=n;i<n+8;i++) r=(r<<1)|(division_row(n-1)[i]-'0');
  assert(n==32 && r==calculate_crc(data,32,0,0));
  run_stop_wait_arq(8,0,0,0,0,1,1); lab_load(); assert(lab_check(0)); lab_flip(3); assert(!lab_check(0));
  puts("Lab tests passed");
}
