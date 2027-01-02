# Verification Results

Project: elyra-vh79
Agent ID: 464
Date: 2027-01-02
Version: 0.1.0

## Local tests

Command:
node --import tsx test.ts

Total tests: 12
Passed: 12
Failed: 0

## TypeScript validation

Status: PASS

Command:
tsc --noEmit --module nodenext --moduleResolution nodenext --target es2022 --skipLibCheck *.ts

## Test coverage

- Default block window
- Invalid request rejection
- Maximum block range enforcement
- Exact token amount formatting
- Zero-decimal token formatting
- Transfer direction and deduplication
- Wrong-network rejection
- Missing contract rejection
- Invalid token decimals rejection
- Unrelated event rejection
- Empty event handling
- Report calculation and scope

## Fixture calculation

Token decimals: 6
Distinct transfer events: 3
Incoming: 5.000000
Outgoing: 2.000000
Self-transferred: 1.000000
Net transfer flow: 3.000000

## Limitations

The calculations above use deterministic
mock RPC fixtures, not live wallet activity.

No live Elyra test job or paid client job
was verified during this local test.

Live deployment and relay price verification
remain pending.
