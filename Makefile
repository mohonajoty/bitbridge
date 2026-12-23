EXPORTS=text_to_binary use_binary calculate_crc run_stop_wait_arq received_bits received_text event_text long_division division_row lab_load lab_bits lab_flip lab_check lab_crc totals metric event event_bits input data trace
wasm/bitbridge.wasm: src/*.c src/*.h
	clang --target=wasm32 -O2 -nostdlib -fno-builtin -Wl,--no-entry $(foreach s,$(EXPORTS),-Wl,--export=$(s)) -o $@ src/*.c
test:
	gcc -Wall tests/test.c src/*.c -o /tmp/bbtest && /tmp/bbtest
