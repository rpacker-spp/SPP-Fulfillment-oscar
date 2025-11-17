# Production Deployment Guide

## Prerequisites
1. Playwright Chromium browser installed in `~/.cache/ms-playwright/chromium-1194/`
2. Google OAuth credentials configured for production domain

## Automated Build Process

### Build Script: `scripts/build-with-playwright.sh`
The production build automatically:
1. Installs Playwright Chromium browser
2. Builds Vite frontend
3. Builds Express backend with esbuild

**Manual build command (if needed):**
```bash
./scripts/build-with-playwright.sh
```

**Or via npm (NOT recommended - doesn't install Playwright):**
```bash
npm run build
```

## Google OAuth Production Setup

### Required Configuration
Add the following to your Google Cloud Console OAuth credentials:

**Authorized JavaScript origins:**
- `https://oscarspp.replit.app`

**Authorized redirect URIs:**
- `https://oscarspp.replit.app/api/auth/google/callback`

### Steps:
1. Go to [Google Cloud Console](https://console.cloud.google.com/apis/credentials)
2. Select your OAuth 2.0 Client ID
3. Add the URLs above to the respective sections
4. Save changes (may take 5-60 minutes to propagate)

## Deployment Checklist

- [x] Playwright Chromium installed locally
- [x] Build script created (`scripts/build-with-playwright.sh`)
- [ ] Google OAuth origins configured for production
- [ ] Google OAuth redirect URIs configured for production
- [ ] Environment secrets configured (BIGCOMMERCE, SENDGRID, etc.)
- [ ] Database connection verified
- [ ] Webhooks pointing to production URL

## Verifying Production Deployment

### Health Checks
```bash
curl https://oscarspp.replit.app/api/health
curl https://oscarspp.replit.app/api/health/pdf
curl https://oscarspp.replit.app/api/version
```

### Expected Responses
- `/api/health`: `{"status":"healthy"}`
- `/api/health/pdf`: `{"status":"healthy","chromiumPath":"/home/runner/.cache/ms-playwright/chromium-1194/chrome-linux/chrome"}`
- `/api/version`: Version info with build ID

### Log Verification
Look for this message in production logs:
```
✅ Using Playwright's standalone Chromium (bypasses Nix store): /home/runner/.cache/ms-playwright/chromium-1194/chrome-linux/chrome
```

## Troubleshooting

### PDF Generation Fails
**Error:** `libnss3.so: cannot read file data`
**Solution:** Playwright Chromium not installed. The build script should handle this automatically.

### Google OAuth Error
**Error:** `redirect_uri_mismatch`
**Solution:** Add production URLs to Google Cloud Console (see above)

### Chromium Not Found
**Error:** `Failed to launch browser`
**Solution:** Run `npx playwright install chromium` manually in production console

## Manual Playwright Installation (Emergency)
If automated installation fails during deployment:
```bash
export PLAYWRIGHT_BROWSERS_PATH=$HOME/.cache/ms-playwright
npx playwright install chromium
```

This installs Chromium to a persistent location that survives restarts.
