# Set up the private R2 bucket

1. In Cloudflare R2, create a private bucket for the environment. Keep public access disabled.
2. Create S3 API credentials scoped to this bucket with object read and write permissions. Set `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` and `R2_BUCKET` in `.env.local` and the corresponding Vercel environment. `R2_KEY_PREFIX`, `R2_UPLOAD_URL_TTL_SECONDS` and `R2_SIGNED_URL_TTL_SECONDS` are optional and default to `basip`, `300` and `600`.
3. Open **R2 → bucket → Settings → CORS policy** and apply the policy below. Use the actual portal origin for each deployment. Add `http://localhost:3001` if the local preview runs on that port. Add any approved Vercel preview origin to its own bucket's policy.

```json
[
  {
    "AllowedOrigins": ["http://localhost:3000", "https://bsip-green.vercel.app"],
    "AllowedMethods": ["PUT", "GET", "HEAD"],
    "AllowedHeaders": ["content-type"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

4. Follow the [deployment guide](deploy.md) for the database migration and any existing files.

The browser supplies `Content-Length` for the file body. The server signs that header and the returned `Content-Type`. [Cloudflare presigned URL documentation](https://developers.cloudflare.com/r2/api/s3/presigned-urls/)
