# Deploy the BASIP portal

Configure Neon, the [private R2 bucket](r2-setup.md) and the portal origin using the [environment settings](../context/env.md). Use distinct development, preview and production data.

## Staff configuration

| Setting | Production value |
|---|---|
| `ADMIN_JWT_SECRET` | A staff signing secret of at least 32 characters, distinct from `JWT_SECRET`. |
| `ADMIN_JWT_EXPIRES_IN` | Staff session lifetime. The default is `8h`. |
| `ADMIN_COOKIE_NAME` | Staff cookie name. The default is `basip_admin`. Use a different name from `AUTH_COOKIE_NAME`. |
| `APP_TIMEZONE` | IANA time zone for registration buckets. The default is `Asia/Karachi`. |
| `NEXT_PUBLIC_TEST_CENTRES` | Client-approved comma-separated test centres. The example values are placeholders. |
| `ADMIN_SEED_EMAIL` | Email of the initial staff account. |
| `ADMIN_SEED_PASSWORD` | Initial password. Production requires at least 12 characters and rejects the development default. |
| `ADMIN_SEED_NAME` | Staff name displayed in the panel and audit history. |

Run the migrations against the intended environment before deploying the new build. The admin migration preserves staff IDs and existing verifier references. If a legacy staff account owns candidate records, the migration stops before deleting that identity. Reassign the owned records to the appropriate candidate identity before retrying.

Run `pnpm db:seed` against the migrated environment. Re-seeding preserves the account's current password. Change the default admin password before go-live. Confirm candidate and admin login use independent cookies, then verify the dashboard and applicant review on synthetic records in Preview.

## Move existing Cloudinary files

Apply migration `0015_r2_storage.sql` before deploying this app version. It flags existing files as legacy. The portal shows a status message for each legacy file until its R2 copy is verified. Run from the repository root using the intended environment's direct database URL.

```sh
node --conditions=react-server --import tsx scripts/migrate-cloudinary-to-r2.ts --dry-run
node --conditions=react-server --import tsx scripts/migrate-cloudinary-to-r2.ts --apply
```

Dry run lists eligible rows without reading either storage service. For apply, set `LEGACY_CLOUDINARY_CLOUD_NAME`, `LEGACY_CLOUDINARY_API_KEY` and `LEGACY_CLOUDINARY_API_SECRET` in the script environment. Rerun apply after fixing any failed rows. A subsequent dry run should report zero eligible rows. Remove the three legacy variables afterwards. The script keeps the source copies available during verification.
