# Arqon Studio on cPanel

Studio runs at https://arqon-studio.areabranca.pt/ with its own document root. The documentation site at arqon.areabranca.pt is a separate deployment.

## Manual deployment and recovery

1. Run `npm run setup`, `npm run build:studio` and `node tools/check-studio-deploy.mjs`, or download the **arqon-studio** artifact from the [Documentation and distribution runs](https://github.com/areabranca/arqon/actions/workflows/docs.yml). The ZIP has index.html at its root.
2. In cPanel → Domains, check the exact document root for arqon-studio.areabranca.pt. Use a dedicated folder. Back up the current index.html outside the public directory.
3. In File Manager upload the extracted index.html from that artifact or from studio/dist/hosted. Keep .htaccess and other files. The intermediate studio/dist/index.html needs separate assets and is unsuitable for a single-file upload.
4. Open the public URL and check the version in Quick actions. Verify the plan for Connections.arq and open a local project. If necessary restore the backup and purge the host cache.

## Automatic release deployment

Use this route only if the host supports cPanel UAPI over HTTPS on port 2083 and uploads over 14 MB. The account token has broad privileges. Prefer a dedicated hosting account, protect release creation and restrict environment access to trusted release tags. Never commit a token or send one in chat.

1. In [GitHub Environments](https://github.com/areabranca/arqon/settings/environments) create **studio-production**. Restrict deployments to release tags matching v*. Add a reviewer if approval is required.
2. Create environment variables **CPANEL_HOST** (TLS server hostname only, without scheme or port) and **STUDIO_DIR** (absolute document root, for example /home/ACCOUNT/public_html/arqon-studio, no trailing slash). Check both against the hosting account. The uploader accepts /home or /home followed by digits and rejects the account root and primary public_html directory.
3. In cPanel → Security → Manage API Tokens create an expiring token. Store **CPANEL_USER** and **CPANEL_TOKEN** as environment secrets. Rotate or revoke the token in cPanel when necessary.
4. Set the **repository** Actions variable [STUDIO_DEPLOY](https://github.com/areabranca/arqon/settings/variables/actions) to true. Remove it or set false to stop future automatic uploads.
5. Publish the matching v-prefixed release at the current main tip. This includes prereleases. Pull requests, pushes and manual builds produce artifacts only. The deploy job runs after release asset publication succeeds. Re-run a failed job only while that release still matches main.

The workflow checks the version, uploads a random public marker to arqon-deploy-check.txt and reads it through the fixed Studio hostname before replacing index.html. Reserve that marker filename. The public response must match the generated HTML byte for byte. Disable HTML rewriting and bypass caching for the marker. Prefer Cache-Control: no-cache for index.html. Verification failures after upload require manual investigation and possibly rollback. Upload is not atomic. A green local simulation does not establish hosting permissions.

References: [cPanel token authentication](https://api.docs.cpanel.net/cpanel/tokens) and [Fileman upload_files](https://api.docs.cpanel.net/specifications/cpanel.openapi/manage-files/fileman-upload_files).
