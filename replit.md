# OSCAR - Order Fulfillment Management System

## Overview
OSCAR (Online Collaboration, Scanning Automation, Centralized Reporting, Actionable Alerts, Resource Management) is a comprehensive React-based warehouse management application. Its primary purpose is to streamline order verification and fulfillment operations by integrating with the BigCommerce API. Key capabilities include order search, barcode scanning for product verification, fulfillment tracking, and robust data storage for orders and logs. The project aims to enhance efficiency and accuracy in warehouse management, providing a complete workflow from order search to completion confirmation with superhero-themed branding. The system also integrates with Fred POS for comprehensive middleware and offers robust B2B quote automation capabilities.

## User Preferences
Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend
- **Framework**: React 18 with TypeScript
- **UI**: shadcn/ui (Radix UI primitives), Tailwind CSS
- **State Management**: React Query (TanStack Query)
- **Routing**: Wouter
- **Form Handling**: React Hook Form with Zod validation
- **Build**: Vite

### Backend
- **Runtime**: Node.js with Express.js
- **Type Safety**: TypeScript
- **Database ORM**: Drizzle ORM with PostgreSQL
- **Build**: esbuild

### Core Features
- **Order Management**: Search, BigCommerce integration, local caching, bin picking numbers display, partial order management with pagination and filtering.
- **Barcode Scanning**: Real-time input, product verification, quantity tracking, supporting keyboard and camera scanning, optimized for UPC/EAN.
- **Fulfillment Tracking**: Progress monitoring, error handling, manual overrides, auto-completion, draft saving.
- **Data Storage**: PostgreSQL for orders, fulfillment logs, and session data.
- **Authentication**: Replit Auth with email/password fallback and authorized user management.
- **Role-Based Access Control (RBAC)**: Granular permission system with custom role management, permission-based authorization middleware, and feature-level access control.
- **Progressive Web App (PWA)**: Enhanced mobile/desktop installation, offline functionality, background sync, push notifications, persistent storage, automatic updates, and comprehensive service worker caching strategies with emergency recovery.
- **Image Gallery**: Modal with zoom, navigation, and multiple image support.
- **Performance Dashboard**: Team metrics, activity timeline, leaderboard, and analytics.
- **Pick List Management**: Creation, tracking, item scanning, export, print, and Slack integration.
- **B2B Quotes**: Management system with email parsing, AI extraction, BigCommerce B2B API integration for companies, products, and shipping. Includes comprehensive search, filtering, email confirmation modal with templates, and Australian GST tax calculation.
- **B2B Quote Automation**: Polling-based quote detection (5-minute interval) with full pagination, automated shipping selection based on configurable rules (cheapest/fastest/preferred carrier), excluded methods filtering, auto-email delivery, manual intervention alerts, email tracking, and robust error handling. This also includes an automated shipping application using BigCommerce B2B dedicated endpoints.
- **Fred POS Integration**: Comprehensive middleware with database schema, Fred API client (async polling), data sync services (items, suppliers, stock, invoices, categories), automated sync scheduler, order push service to Fred POS with SKU mapping and manual review queue, automated order sweep service monitoring BigCommerce order status changes (Shipped/Completed) with configurable sync-from-date filtering, JSON payload preview/copy for testing, and an admin dashboard for settings, manual sync, item browsing, stock monitoring, and sync logs. **Authentication: Dual-header support (Ocp-Apim-Subscription-Key + FredApiKey). Supports FRED_SUBSCRIPTION_KEY and FRED_API_KEY in Replit Secrets, or single key used for both headers. Automatic fallback to database. TLS/HTTPS encryption for all API calls.**
- **Automated Sync System**: Background synchronization of products and orders with BigCommerce API (V3 Catalog API), including variant sync, 3-month order data limit, and preservation of local manual order flags.
- **Invoice Automation System**: Webhook-based PDF invoice generation using **Puppeteer with multi-tier Chromium detection**. Detection strategy: (1) In production, uses `@sparticuz/chromium` package for serverless/Reserved VM environments; (2) Nix Chromium via `which` command; (3) CHROMIUM_PATH env var; (4) Common Nix store paths; (5) Puppeteer bundled browser fallback. Includes backup sweep service (10-minute interval), SendGrid integration for email delivery, and PDF storage. **Production deployment (Dec 2025)**: Uses `@sparticuz/chromium` package which provides a Chromium binary optimized for containerized environments where Nix packages are unavailable. **Chromium Pre-warming**: Browser is initialized at startup BEFORE webhook manager, eliminating cold-start failures where Chromium wasn't ready when webhooks arrived. **Queue-Based Processing (Dec 2025)**: Webhooks now create jobs in `invoice_jobs` table AND attempt immediate processing. If Chromium isn't ready or processing fails, the background worker (polls every 10s) retries with exponential backoff (1m, 5m, 15m, 30m, 60m) up to 5 attempts before marking jobs as "dead". Admin endpoints: GET `/api/invoices/queue/status`, POST `/api/invoices/queue/retry/:jobId`, POST `/api/invoices/queue/clear-failed`. **Critical Fix (Dec 11, 2025)**: Fixed snake_case to camelCase column mapping in `claimNextJob()` - raw SQL was returning `order_id` but code expected `orderId`, causing ALL queued invoice jobs to fail with "Cannot read properties of undefined". Invoice worker now properly maps PostgreSQL column names. **Critical Fixes (Nov 2025)**: (1) Resolved duplicate webhook detection logic that was blocking ALL webhooks by comparing placeholder `orderStatus` values - now properly filters by event type + 10s time window only. (2) Fixed PDF regeneration bug where incomplete invoices (created by webhook but missing PDF) were regenerated in memory but NOT saved to storage or database - now `createInvoice()` properly saves regenerated PDFs to App Storage and updates invoice records with pdf_url, pdf_path, and pdfToken. (3) Added Chromium pre-warming at startup to ensure browser is ready before webhooks arrive - fixed 100% webhook failure rate during peak hours. (4) **Fixed fire-and-forget webhook bug**: Changed webhook handler to await invoice processing before responding (25s timeout with graceful fallback). Previously, webhooks responded 200 OK immediately, allowing Autoscale containers to suspend mid-PDF-generation, leaving placeholder invoices without PDFs.
- **Fast Movers Analytics**: Sales volume tracking and product ranking system with preset filters and A4 print formatting.
- **Refund System**: Individual item and full order refund processing.
- **CloudTalk Integration**: Telephony integration with automatic contact sync from BigCommerce orders, enabling customer service agents to see caller information and order details during calls. Features: click-to-call, SMS messaging, communication history tracking, webhook-based interaction logging, E.164 phone normalization (Australian +61), and HTTP Basic Auth (CLOUDTALK_ACCESS_KEY_ID + CLOUDTALK_ACCESS_KEY_SECRET in Replit Secrets with database fallback).
- **Click & Collect**: Comprehensive in-store pickup management system with automatic order detection via webhook (shipping methods: "Ship to Store" / "Click and Collect"). Features: dual-view interface (full Management View + simplified Kiosk View for store@superpharmacyplus.com.au), order search (by order number/customer name/phone), status tracking (order_confirmed → ready_for_collection → collected → overdue), canvas-based signature capture, **immediate SMS notification via SMSGlobal** when status changes to ready_for_collection (Day 0 template sent instantly), automated SMS reminder polling for subsequent reminders (configurable intervals: days 5, 10, 28 calculated from readyForCollectionAt timestamp), manual SMS sending with validation, comprehensive activity/audit logging, downstairs location flag, and automated overdue detection (>28 days since ready). Database schema: 6 tables (orders, activities, SMS templates, SMS log, signatures, automation_rules). Scheduler runs daily at 9 AM for follow-up reminders only (Day 0 is sent immediately on status change). **BigCommerce Status Sync (Feb 2026)**: Two configurable automation rules stored in `click_collect_automation_rules` table with admin toggles: (1) OSCAR → BigCommerce: When order status changes to ready_for_collection, updates BC order status to "Awaiting Pickup" (status_id 8) via `PUT /v2/orders/{id}`. When order is marked as collected, updates BC status to "Completed" (status_id 10). (2) BigCommerce → OSCAR: Poller detects BC orders with "Awaiting Pickup" status and auto-updates OSCAR status to ready_for_collection (for orders in order_confirmed or pending_dispatch). Both rules are disabled by default and can be toggled independently from the Click & Collect Settings page.
- **Observability**: 
  - `/api/version` - Application version, build ID, environment
  - `/api/health` - Basic health check (database connection, server status)
  - `/api/health/pdf` - PDF generation service health (Chromium browser status)
  - `/api/health/deployment` - Deployment status (uptime, Reserved VM detection, background services)
  - `/api/health/workers` - Background workers health (invoice worker, sweep service, Chromium status, all services)
  - `/api/health/webhooks` - Webhook delivery health (last 24h stats, alerts)
  - `/api/health/webhooks/detailed` - Enhanced webhook monitoring dashboard (hourly breakdowns, failures)
  - `/api/webhooks/test` - Webhook testing tool (simulates webhooks for debugging)

### Design Principles
- **UI/UX**: Clean, responsive, superhero-themed design with intuitive navigation and blue highlights.
- **Modularity**: Reusable and maintainable components.
- **Performance**: Highly optimized with sub-second response times, leveraging local database caching.
- **Security**: Secure authentication, password management, protected API endpoints, and **Replit Secrets for sensitive credentials** (Fred API keys stored encrypted, never in database).
- **Scalability**: PostgreSQL designed for growing data volumes with efficient indexing and batch operations.
- **Reserved VM Optimizations**: Database connection pooling, environment-aware cookie security, and increased timeouts for stability. **CRITICAL**: Background services (invoice sweep, B2B polling, Click & Collect scheduler) use `setInterval()` which requires Reserved VM deployment to run continuously. Autoscale deployments will NOT run these services when idle. **Background Services Architecture (Dec 2025)**: All background services are now initialized via `server/background-services.ts` using STATIC imports (not dynamic) to ensure esbuild doesn't tree-shake them during production bundling. This fixed an issue where production builds were not starting background workers because dynamic imports were being optimized out. **Database Connection Strategy (Jan 2026)**: Uses Neon HTTP driver for production (more stable for Reserved VM/Autoscale) and WebSocket pooling for development (better for long-running connections). This fixes 502 errors caused by WebSocket connection failures in containerized environments.
- **Permission-Based UI Visibility (Jan 2026)**: Dashboard buttons visibility is now controlled by granular permissions instead of just admin role. Admin Tools visibility requires `admin.tools.access` permission. Team Management visibility requires `admin.users.manage` permission. Kiosk-only mode (users with `click_collect.kiosk_only` permission) shows only Click & Collect button on mobile dashboard, hiding all other navigation options.

## External Dependencies
- **BigCommerce API**: REST API v2, B2B V3 Access Token (unified for Store API, B2B Management API v3, and B2B Storefront API v2).
- **PostgreSQL**: Primary database.
- **Neon Database**: Cloud PostgreSQL provider.
- **Radix UI**: UI primitives.
- **Lucide React**: Icon system.
- **date-fns / date-fns-tz**: Date formatting and manipulation.
- **React Query (TanStack Query)**: Server state management.
- **React Hook Form / Zod**: Form validation.
- **@zxing/library**: Camera-based barcode scanning.
- **Tanda API**: Roster management.
- **OpenAI API**: AI-powered search term generation and B2B quote parsing.
- **SendGrid**: Email notifications.
- **Slack API**: Pick list notifications.
- **Recharts**: Charting library.
- **Google Places API**: B2B address autocomplete fallback.
- **Puppeteer**: Headless Chrome automation for PDF generation.
- **@sparticuz/chromium**: Chromium binary for serverless/containerized production environments (Reserved VM deployments).
- **SMSGlobal API**: SMS delivery platform for Click & Collect notifications with OAuth MAC authentication (SMSGLOBAL_API_KEY + SMSGLOBAL_API_SECRET in Replit Secrets). Sender ID configured via SMSGLOBAL_SENDER_ID secret (set to "SUPRPCYPLUS" - the registered sender ID with SMSGlobal, max 11 chars).