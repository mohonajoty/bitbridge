# BitBridge

**A data communication simulator with CRC error detection, a noisy channel and Stop-and-Wait ARQ.**

BitBridge shows how a message travels from a sender to a receiver, gets damaged by noise, and is sent again. The calculations are written in C, compiled to WebAssembly and displayed in a web page.

| | |
|---|---|
| Course | CSE 312, Data Communication Lab (section 242_D3) |
| University | Green University of Bangladesh |
| Team | Mohona Akter Joty, Tofayel Bhuiyan, Khandakar Fazilat |
| Teacher | Mayeesha Farjana |

## Features

- Sends text (ASCII, up to 64 characters) or binary (up to 512 bits).
- Frame sizes of 8, 16, 32 or 64 data bits.
- CRC-8, CRC-16 or CRC-32.
- Adjustable noise, ACK loss, ACK damage, retry limit (0 to 10) and random seed.
- Step-by-step CRC view, CRC-8 long division and a "Break a bit" lab.
- Six ready-made ACK loss scenarios.
- Animation, transmission log, totals and noise comparison graphs.

## How to run

**Quickest:** open `BitBridge-phone.html` in Chrome or Safari.

**Project version:** run this inside the project folder, then open http://localhost:8000

```bash
python3 -m http.server      # on Windows: python -m http.server
```

**For developers:**

```bash
make test    # run the C tests (needs gcc)
make -B      # rebuild the WebAssembly engine (needs clang and lld)
```

`make` does not regenerate `BitBridge-phone.html`.

## Diagrams

### 1. System architecture

```mermaid
flowchart LR
    U([User]) --> H["index.html and style.css<br/>Page and design"]
    H --> J["js/app.js<br/>Buttons and display"]
    J -->|inputs| W{{"bitbridge.wasm<br/>C engine"}}
    W -->|results| J
    C1["src/crc.c<br/>Data and CRC"] -.compiled into.-> W
    C2["src/arq.c<br/>Noise, ARQ, measurements"] -.compiled into.-> W
    C3["src/lab.c<br/>Long division, bit flip"] -.compiled into.-> W
```

### 2. Overall program flow

```mermaid
flowchart TD
    A([Start]) --> B[/Enter message and settings/]
    B --> C{Input valid?}
    C -- No --> E[Show error message] --> B
    C -- Yes --> D[Convert input to bits]
    D --> F[Split bits into frames]
    F --> G[Add sequence bit and CRC]
    G --> H[Send frame through noisy channel]
    H --> I{CRC matches?}
    I -- No --> R
    I -- Yes --> J[Deliver data, or ignore if duplicate]
    J --> K{ACK received intact?}
    K -- No --> R{Retries left?}
    R -- Yes --> H
    R -- No --> S[Stop: retry limit reached]
    K -- Yes --> L{More frames?}
    L -- Yes --> G
    L -- No --> M[Success]
    S --> N[/Show output, log and measurements/]
    M --> N
    N --> Z([End])
```

### 3. Stop-and-Wait ARQ

The sender sends one frame and waits for its ACK before sending the next.

```mermaid
sequenceDiagram
    participant S as Sender
    participant C as Noisy channel
    participant R as Receiver

    Note over S,R: Case 1. Success
    S->>C: Frame, Seq 0
    C->>R: Frame arrives intact
    R-->>S: ACK

    Note over S,R: Case 2. Frame damaged
    S->>C: Frame, Seq 1
    C->>R: Bits flipped
    Note over R: CRC fails, frame discarded
    Note over S: Timeout
    S->>R: Resend Seq 1
    R-->>S: ACK

    Note over S,R: Case 3. ACK lost or damaged
    S->>R: Frame, Seq 0
    R--xS: ACK lost or damaged
    Note over S: Timeout
    S->>R: Resend Seq 0
    Note over R: Duplicate, data ignored
    R-->>S: ACK
```

### 4. Frame structure

```mermaid
flowchart LR
    A["Sequence number<br/>1 bit"] --- B["Data<br/>up to 8, 16, 32 or 64 bits"] --- C["CRC<br/>8, 16 or 32 bits"]
```

The CRC covers the sequence bit and the data. Noise can flip any bit in the frame.

### 5. CRC check

```mermaid
flowchart TD
    A[Sender: sequence bit and data] --> B[Calculate CRC]
    B --> C[Append CRC to frame]
    C --> D[Noisy channel]
    D --> E[Receiver: recalculate CRC]
    E --> F{Same as received CRC?}
    F -- Yes --> G[Accept frame]
    F -- No --> H[Reject frame]
```

| Type | Polynomial | Starting value | Notes |
|---|---|---|---|
| CRC-8 | `0x07` | `0x00` | |
| CRC-16/CCITT-FALSE | `0x1021` | `0xFFFF` | |
| CRC-32 | `0x04C11DB7` | `0xFFFFFFFF` | Reflected, with final XOR |

## Simulation timing

| Setting | Value |
|---|---|
| Data rate | 1000 bit/s |
| One-way delay | 10 ms |
| Timeout | 200 ms |
| ACK size | 8 bits |

Time is simulated, so it is not the real running time.

## Measurements

| Name | Meaning |
|---|---|
| Attempts | Number of frame transmissions |
| Bit error rate | Flipped bits ÷ sent bits |
| Frame error rate | Damaged transmissions ÷ all transmissions |
| Throughput | Sent bits ÷ total time |
| Goodput | Delivered data bits ÷ total time |
| Retransmission rate | Repeat transmissions ÷ all transmissions |
| Delivery % | Delivered frames ÷ all frames × 100 |
| Efficiency % | Delivered data bits ÷ sent bits × 100 |
| Delay | Total simulated time in seconds |
| Retransmissions | Number of repeat transmissions |
| Undetected errors | Damaged frames that the CRC accepted |

## Project structure

```text
BitBridge/
├── index.html               Web page
├── BitBridge-phone.html     Single-file copy
├── Makefile                 Build and test commands
├── README.md
├── css/style.css            Design
├── js/app.js                Buttons and display
├── src/
│   ├── bitbridge.h          Shared declarations
│   ├── crc.c                Data conversion and CRC
│   ├── arq.c                Noise, ARQ and measurements
│   └── lab.c                Long division and bit flip
├── wasm/
│   ├── bitbridge.wasm       Compiled C engine
│   └── bitbridge-fallback.js   JavaScript version of the engine
└── tests/test.c             C tests
```

## Limitations

- Built with clang, not Emscripten.
- CRC detects errors but cannot correct them. There is no Hamming code.
- Long division covers CRC-8 and the first 32 data bits only.
- The step-by-step CRC view covers the first 128 bits.
