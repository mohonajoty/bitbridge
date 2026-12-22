CC ?= gcc
CFLAGS = -std=c11 -Wall -Wextra -Wpedantic -O2 -Iinclude
SRC = src/crc.c src/checksum_parity.c src/hamming.c src/framing.c src/protocols.c src/network.c
all: bitbridge test_all
bitbridge: $(SRC) src/main.c ; $(CC) $(CFLAGS) $^ -o $@
test_all: $(SRC) tests/test_all.c ; $(CC) $(CFLAGS) $^ -o $@
test: test_all ; ./test_all
clean: ; rm -f bitbridge test_all
