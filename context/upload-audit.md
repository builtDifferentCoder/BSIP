# Upload audit — December 9, 2026

This records the upload behavior in production source at commit `8c4b057`. Sizes and image settings below are defaults. Deployed environment variables can override them.

| Field | Accepted types | Browser maximum | Server maximum | Compression | Storage |
| --- | --- | --- | --- | --- | --- |
| Passport-size photograph | JPEG, PNG from the configured type list | 5 MB at selection and after preparation | 5 MB at signing and object verification | Browser Web Worker, JPEG, up to 800 px, strips EXIF. Starts at 0.8 quality and steps down to 0.6 with a 500 KB target. | Private R2 |
| Combined documents PDF | PDF | 10 MB via `NEXT_PUBLIC_DOCUMENTS_PDF_MAX_MB` | Same configurable limit at signing and object verification | None. The browser checks size and sends the PDF as picked. | Private R2 |
| Voucher payment receipt | JPEG, PNG, PDF from the configured type list | 5 MB at selection and after preparation | 5 MB at signing and object verification | The browser compresses images using the same JPEG settings as the photo, with a 2000 px cap. PDFs pass through unchanged. | Private R2 |
| Retired uploads, including identity and academic evidence, technical and other certificates, licence photos and experience attachments | No new uploads | — | Presign rejects retired fields | — | Older records only. R2 for transferred files and legacy references for files awaiting transfer. |

Both image limits use `NEXT_PUBLIC_MAX_UPLOAD_MB`, as do receipt PDFs. The server validates the requested size and type before signing, then checks the uploaded object's size, type and signature before accepting it.

The current size error omits the selected file's size, and the document bundle hint lacks the scanning tip. Recovered browser files should be rechecked before presign because limits may have changed since selection. The compressor already runs on both active image fields. If its quality passes miss the target, it currently accepts the larger JPEG as long as it satisfies the field limit.

Follow-up changes show both sizes at selection and before presign, add the scanning tip, and use a bounded resize pass when the standard JPEG quality passes miss the target. The configured field limits and server checks stay in effect.
