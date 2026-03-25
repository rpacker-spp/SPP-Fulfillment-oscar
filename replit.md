# OSCAR - Order Fulfillment Management System

## Overview
OSCAR is a comprehensive React-based warehouse management application designed to streamline order verification and fulfillment operations. It integrates with the BigCommerce API to provide features like order search, barcode scanning for product verification, fulfillment tracking, and robust data storage. The project aims to enhance efficiency and accuracy in warehouse management, offering a complete workflow from order search to completion confirmation. It also integrates with Fred POS for middleware capabilities and offers robust B2B quote automation.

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
- **Order Management**: Search, BigCommerce integration, partial order management with pagination and filtering.
- **Barcode Scanning**: Real-time input, product verification, quantity tracking, supporting keyboard and camera scanning.
- **Fulfillment Tracking**: Progress monitoring, error handling, manual overrides, auto-completion, draft saving. Webhook-based auto-creation of "New" fulfillment logs for orders reaching Order Confirmed or Pending Dispatch status, with duplicate prevention.
- **Data Storage**: PostgreSQL for orders, fulfillment logs, and session data.
- **Authentication**: Replit Auth with email/password fallback and authorized user management.
- **Role-Based Access Control (RBAC)**: Granular permission system with custom role management and feature-level access control.
- **Progressive Web App (PWA)**: Enhanced mobile/desktop installation, offline functionality, background sync, push notifications, and comprehensive service worker caching.
- **Image Gallery**: Modal with zoom and navigation.
- **Performance Dashboard**: Team metrics, activity timeline, leaderboard, and analytics.
- **Pick List Management**: Creation, tracking, item scanning, export, print, and Slack integration.
- **B2B Quotes**: Management system with email parsing, AI extraction, BigCommerce B2B API integration for companies, products, and shipping. Includes search, filtering, email confirmation, and Australian GST calculation.
- **B2B Quote Automation**: Polling-based quote detection with automated shipping selection, auto-email delivery, manual intervention alerts, and email tracking.
- **Fred POS Integration**: Middleware with Fred API client, data sync services (items, suppliers, stock, invoices, categories), automated sync scheduler, order push service, automated order sweep service, and an admin dashboard. Low-stock threshold is configurable via admin settings. International tax-free toggle removes GST (tax=0) for non-Australian orders while keeping inclusive pricing. Fred API uses nested PascalCase response format (item.Inventory.SOHQuantity, item.Prices.RetailPrice, item.Vendors[], item.Barcodes[]) with flat camelCase fallbacks. Stock tab shows code, barcode, SOH, retail/cost/RRP prices, brand, and vendor info. API reference saved as skill at `.agents/skills/fred-api/`.
- **Fred Product Matching Service** (`server/services/fred-matching-service.ts`): Centralised priority-chain resolver for linking BC order line items (including variant SKUs) to Fred POS items. Priority: (1) manual `fred_sku_mappings` entry → (2) direct SKU match → (3) UPC barcode (from BC variant) → (4) GTIN barcode. Auto-saves any successful chain match back to `fred_sku_mappings` so subsequent orders resolve instantly. Also used by stock sync to look up items by HQID.
- **Fred Multi-Barcode Storage** (`fred_item_barcodes` table): Stores all barcodes from `item.Barcodes[]` per Fred item (not just the first). Populated during item sync. `getFredItemByAnyBarcode()` checks this table first before falling back to the primary barcode column. Admin UI allows adding/deactivating barcodes per item.
- **Fred Item Identifier Editing**: Fred items table in admin shows HQID column. Edit button opens a dialog to update HQID and primary barcode, and manage additional barcodes (add/deactivate).
- **Manual Review Suggestions**: Manual review queue now shows auto-match suggestions per unmapped SKU (match method + confidence), BC UPC/GTIN barcodes for reference, and one-click "Accept" to create the mapping. Also the SKU mappings list is enriched with BC product name, UPC, and GTIN.
- **Automated Sync System**: Background synchronization of products and orders with BigCommerce API (V3 Catalog API), including variant sync.
- **Invoice Automation System**: Webhook-based PDF invoice generation using Puppeteer with multi-tier Chromium detection. Includes a backup sweep service, SendGrid integration for email delivery, PDF storage, Chromium pre-warming, and queue-based processing with exponential backoff.
- **Fast Movers Analytics**: Sales volume tracking and product ranking system.
- **Refund System**: Individual item and full order refund processing.
- **CloudTalk Integration**: Telephony integration with automatic contact sync, click-to-call, SMS messaging, communication history tracking, and webhook-based interaction logging. Includes retry-with-backoff for API resilience and input sanitization for contact creation.
- **Status Update Rules**: Automated order status management engine with configurable rules, AEST timezone support, business day calculations, and a scheduled background processor. Uses BigCommerce custom label mapping (Order Confirmed=11, Pending Dispatch=9). Supports array-based and substring payment method matching. **Always uses `BIGCOMMERCE_SHIPPING_ACCESS_TOKEN` (first in the fallback chain) for all BigCommerce order status write operations** — this is the token with Orders: Modify scope. Do NOT change this to `BIGCOMMERCE_ACCESS_TOKEN` as that token is read-only and returns 403. Token priority in `status-update-rules-engine.ts`: `BIGCOMMERCE_SHIPPING_ACCESS_TOKEN` → `BIGCOMMERCE_ACCESS_TOKEN` → `BC_ACCESS_TOKEN`.
- **Click & Collect**: In-store pickup management system with automatic order detection. Features include a dual-view interface (Management + Kiosk), order search, status tracking, canvas-based signature capture, immediate SMS notification via SMSGlobal, automated SMS reminders, activity/audit logging, and automated overdue detection. Includes configurable automation rules for syncing status with BigCommerce. Uses BIGCOMMERCE_SHIPPING_ACCESS_TOKEN for shipment creation and order status updates (creates shipment via POST /v2/orders/{id}/shipments before updating status to Shipped).
- **Observability**: Endpoints for application version, health checks (database, PDF service, deployment, workers, webhooks), and a webhook testing tool.
- **B2B Admin**: Full B2B invoice management dashboard powered by the BigCommerce B2B Edition API (`https://api-b2b.bigcommerce.com/api/v3/io/ip`). Features: outstanding invoice listing grouped by company, overdue detection, offline payment recording (single or bulk multi-invoice with per-invoice amount override), automatic BigCommerce order status update from "Awaiting Payment" (status_id=7) to "Awaiting Fulfillment" (status_id=11) on full payment, invoice resend via email (individual or bulk, with custom message support). Analytics: Orders Over Time chart, Top Companies by Spend table. B2B orders are flagged with badges and banners on the Search Orders, Partial Orders, and Order Fulfillment pages using a shared `GET /api/b2b-admin/b2b-order-ids` endpoint (5-minute in-memory cache). Backend services: `server/services/bigcommerceB2BInvoices.ts`, `server/services/bigcommerceOrders.ts`, `server/routes/b2bAdmin.ts`. Frontend: `client/src/pages/b2b-admin.tsx`, `client/src/components/B2BAdmin/PaymentModal.tsx`, `client/src/components/B2BAdmin/ResendInvoiceModal.tsx`.

### Design Principles
- **UI/UX**: Clean, responsive, superhero-themed design with intuitive navigation.
- **Modularity**: Reusable and maintainable components.
- **Performance**: Highly optimized with local database caching.
- **Security**: Secure authentication, protected API endpoints, and Replit Secrets for credentials.
- **Scalability**: PostgreSQL for growing data volumes.
- **Reserved VM Optimizations**: Database connection pooling, environment-aware cookie security, increased timeouts, and static imports for background services. Uses Neon HTTP driver for production database connections.
- **Permission-Based UI Visibility**: Dashboard button visibility controlled by granular permissions, supporting a kiosk-only mode.

## BigCommerce API Token Reference

| Environment Variable | Purpose | Scopes |
|---|---|---|
| `BIGCOMMERCE_SHIPPING_ACCESS_TOKEN` | **Order status writes, shipment creation, all write operations in the status rules engine** | Orders: Modify, Shipping: Modify |
| `BIGCOMMERCE_ACCESS_TOKEN` | General read operations (orders, products, catalog sync, invoice generation) | Orders: Read Only, Products: Read Only |
| `BC_ACCESS_TOKEN` | Legacy fallback — rarely used directly | Varies |

**Critical rule**: Any code that writes/updates order status via the BC v2 API (`PUT /v2/orders/{id}`) **must** try `BIGCOMMERCE_SHIPPING_ACCESS_TOKEN` first. Using `BIGCOMMERCE_ACCESS_TOKEN` for writes returns a 403 — it is read-only. This applies to `status-update-rules-engine.ts` and anywhere else order status is programmatically changed.

## External Dependencies
- **BigCommerce API**: REST API v2, B2B V3 Access Token.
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
- **@sparticuz/chromium**: Chromium binary for serverless/containerized production environments.
- **SMSGlobal API**: SMS delivery platform for Click & Collect notifications.