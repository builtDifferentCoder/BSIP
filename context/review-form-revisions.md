# BASIP application revisions

## Development migration dry run

The read-only command found four existing applications. On apply, it would update all four, retire four draft document rows and retain ten older submitted document rows. No technical certificate needed a path change in this sample.

```text
Dry run (read only)
2ccde6b7-09f3-4376-af3c-4dffd9120fed [submitted] postal address, test centre, legacy submission; keep 5 older document(s)
5555c5d1-1eaa-4efa-989f-b541894f855f [draft] postal address, delete 3 retired draft document(s)
9f391adc-4f29-4ac8-934e-b38e1bdad1b2 [submitted] postal address, academic qualifications, test centre, legacy submission; keep 5 older document(s)
a8ee1618-fd45-44ab-9b5e-7eb2e05c603b [draft] postal address, test centre, delete 1 retired draft document(s)
Rows: 4, 4 changed, 4 draft document(s) removed, 0 certificate(s) moved, 10 submitted older document(s) retained.
```
