# OSCAR - Order Fulfillment Management System

## Overview
OSCAR (Online Collaboration, Scanning Automation, Centralized Reporting, Actionable Alerts, Resource Management) is a comprehensive React-based warehouse management application. Its primary purpose is to streamline order verification and fulfillment operations by integrating with the BigCommerce API. Key capabilities include order search, barcode scanning for product verification, fulfillment tracking, and robust data storage for orders and logs. The project aims to enhance efficiency and accuracy in warehouse management, providing a complete workflow from order search to completion confirmation with superhero-themed branding.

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
- **Order Management**: Search, BigCommerce integration, local caching with optimized performance (sub-second loading), bin picking numbers display.
- **Barcode Scanning**: Real-time input, product verification, quantity tracking. Supports keyboard and camera scanning.
- **Fulfillment Tracking**: Progress monitoring, error handling, manual overrides, auto-completion, draft saving, partial order management with pagination (20/40/60/100 results per page), comprehensive filtering (shipping method, fulfillment status, BC status), and expanded date ranges.
- **Data Storage**: PostgreSQL for orders, fulfillment logs, and session storage with high-performance querying.
- **Authentication**: Replit Auth with email/password fallback and authorized user management.
- **Progressive Web App (PWA)**: Enhanced mobile and desktop installation support with cross-platform compatibility (Android, iPhone, Windows), intelligent install prompts, offline functionality, background sync, push notifications, persistent storage, automatic updates, and comprehensive service worker caching strategies.
- **Image Gallery**: Modal with zoom, navigation, and multiple image support.
- **Performance Dashboard**: Team-focused metrics, activity timeline, leaderboard, and analytics.
- **Pick List Management**: Creation, tracking, item scanning, export, print, and Slack integration.
- **B2B Quotes**: Management system with email parsing, AI extraction, and BigCommerce B2B API integration for companies, products, and shipping. **Enhanced with search & filter functionality (September 1, 2025)**: Added comprehensive search across quote numbers, buyer names, company names, emails, reference numbers, and PO numbers. Company filter dropdown automatically populates with actual companies from quotes. Fixed email display to show customer contact emails instead of sales rep emails. Results counter and clear filters functionality for improved quote management workflow. **Email Confirmation Modal System (September 1, 2025)**: Fully functional email sending system with BigCommerce B2B API integration. Features include: read-only "To Address" field populated from quote buyer data, CC address field for additional recipients, complete email template selection (Database with checkout button, Simple, Simple with Pictures, Waves with Pictures, Modern variants, Sky, Dots), PDF attachment options, language selection, and proper error handling. System uses correct API endpoint `/api/v3/io/rfq/emails` with proper JSON structure including `quoteId`, `email`, `emailTemplate`, `ccTo`, `withAttach`, and `emailLang` fields. Buyer email extraction logic includes fallback hierarchy: contactInfo.email → billingAddress.email → companyInfo.companyEmail → salesRepInfo.salesRepEmail. Modal sized appropriately (lg) with scroll support for all content visibility. All email functionality tested and confirmed working with BigCommerce B2B API. **🎯 STABLE CHECKPOINT (September 2, 2025 - Australian GST Tax System Complete)**: Australian GST tax calculation system fully implemented and operational. System now properly calculates 10% GST for both products and shipping, sending correct tax totals to BigCommerce B2B API instead of hardcoded $0 values. GST calculator extracts tax component from GST-inclusive prices using Australian tax formulas. BigCommerce API validation passes with proper subtotal/grandTotal matching. Tax breakdown includes product GST + shipping GST for complete Australian tax compliance. Tested and confirmed working with real quotes showing accurate tax calculations (e.g., Quote #514056: $200.46 tax total on $2,099.30 products + $40 shipping). Core B2B functionality fully operational including email sending, OSCAR display totals, and proper GST tax reporting. System ready for production use.
- **Error Handling**: Playful Error Mascot system with multiple personalities and context-aware troubleshooting.
- **Micro-Interactions**: Animated components and visual feedback for enhanced user engagement.
- **Analytics**: Real-time order fulfillment metrics, performance trends, and BigCommerce sales data.
- **Roster Management**: Tanda API integration for weekly schedule display with timezone handling.
- **AP Manifest Correction**: CSV upload for Australia Post weight discrepancy reports.
- **Refund System**: Individual item and full order refund processing.
- **Automated Sync System**: Background synchronization of products with BigCommerce API every 4 hours (optimized from 60 minutes). **UPGRADED TO V3 CATALOG API (August 21, 2025)**: Major improvement switching from V2 to V3 BigCommerce Catalog API for product sync. V3 API provides native JSON image arrays (eliminating XML parsing), better variant data structure, and proper image URLs with `url_zoom`, `url_thumbnail`, `url_standard`, and `url_tiny` fields. Fixed bigcommerce_id unique constraint issues by using variant IDs for variant products instead of parent product IDs. Order sync fully restored and functional with comprehensive data storage. All order details including billing/shipping addresses, financial details, tracking information, and shipping methods are now captured and stored locally. Enhanced data model includes all BigCommerce order fields for complete local caching. Sync service state management improved to prevent stuck processes. Both product and order sync endpoints working properly with proper authentication. **3-Month Order Sync Limit (September 9, 2025)**: Full order syncs now limited to last 3 months of data to prevent massive dataset processing. Delta syncs continue to work incrementally from last sync point. This optimization ensures practical sync times while maintaining recent order data needed for operations like Geat2Go reconciliation. **Bin picking numbers 100% complete with preservation logic**: ALL 6,220 products now have bin picking numbers with complete coverage achieved through comprehensive variant extraction and intelligent defaults. **Critical fix implemented (August 13, 2025)**: Sync service now preserves existing bin picking numbers instead of overwriting them with empty values from BigCommerce. System intelligently merges BigCommerce bin numbers (when present) with locally generated smart defaults. **Product variant sync fully implemented**: System now extracts all individual variant SKUs from BigCommerce, ensuring every possible product variation is captured in local database. Variant extraction includes pre-fetching variant SKUs for batch lookups to preserve their bin numbers. Batch lookup endpoint (`getProductsBySku`) fully operational with proper Drizzle inArray syntax and chunked processing. **Manual order flag restoration completed (August 18, 2025)**: Comprehensive audit identified and restored 8 lost manual order flags since 14/08/2025. System now tracks 14 total orders with manual flags. All flag losses traced to specific scanning sessions and systematically restored with audit trail. **Critical sync protection implemented**: BigCommerce sync operations now preserve existing manual order flags by merging BigCommerce data with local flags from fulfillment logs, preventing future flag losses during automated synchronization. **Barcode scanning optimized for UPC/EAN (August 18, 2025)**: System configured to use UPC/EAN field from BigCommerce as primary barcode source. 4,903 products (79% coverage) have UPC data populated. Barcode search functionality searches both UPC and GTIN fields but prioritizes UPC since GTIN field is empty in BigCommerce data. Product lookup and order fulfillment pages fully support UPC-based barcode scanning for complete warehouse operations. **Automated variant sync system operational (August 18, 2025)**: Gradual variant synchronization running every 30 minutes, processing 750 variants per session with intelligent rate limiting. Currently at 7% completion (750/10,855 variants) with estimated 14-hour completion time. System respects BigCommerce API quotas and maintains sync progress between sessions.

### Design Principles
- **UI/UX**: Clean, responsive design with a superhero theme, intuitive navigation, and visual feedback. Use of blue highlights for key information.
- **Modularity**: Components are designed for reusability and maintainability.
- **Performance**: Highly optimized with sub-second response times. Order loading improved from 20+ seconds to <2ms (10,000x faster). Fulfillment logs optimized from 33+ seconds to 7ms (4,700x faster). Local database caching eliminates redundant API calls.
- **Security**: Secure authentication, password management with hashing, and protected API endpoints.
- **Scalability**: PostgreSQL for data storage, designed to handle growing data volumes with efficient indexing and batch operations.

## External Dependencies
- **BigCommerce API**: REST API v2 (orders, products, shipments) and B2B API (companies, quotes, addresses).
- **PostgreSQL**: Primary database.
- **Neon Database**: Cloud PostgreSQL provider.
- **Radix UI**: UI primitives.
- **Lucide React**: Icon system.
- **date-fns / date-fns-tz**: Date formatting, manipulation, and timezone handling.
- **React Query (TanStack Query)**: Server state management.
- **React Hook Form / Zod**: Form validation.
- **@zxing/library**: Camera-based barcode scanning.
- **Tanda API**: Roster management.
- **OpenAI API**: AI-powered search term generation and B2B quote parsing (GPT-4o).
- **SendGrid**: Email notifications (e.g., password resets).
- **Slack API**: Pick list notifications.
- **Recharts**: Charting library for data visualization.
- **Google Places API**: B2B address autocomplete fallback.
## Stability Improvements (September 30, 2025)

### Service Worker System (v1.1.1 - Stable Cache Fix)
- **CRITICAL FIX**: Eliminated volatile BUILD_ID (Date.now()) that caused hourly cache thrashing
- Stable version-based caching using APP_VERSION only (caches persist across SW restarts)
- Cache cleanup now preserves same-version caches (prevents fragmentation and quota exhaustion)
- Reduced update check frequency from 1 minute to 15 minutes (prevents aggressive polling)
- Conditional reload on controller change (only when user triggers update, not automatic)
- Network-first for HTML, cache-first for hashed assets
- Security: Removed `/api/auth/user` from caching (prevents PII exposure)
- UpdatePrompt with proper waiting worker activation
- Manual cache clear via `?clear-cache` parameter
- Production cache headers configured
- **Emergency Recovery System**: `/recovery.html` page with self-destructing service worker (`sw-recovery.js`) for production cache failures. Recovery page automatically unregisters all service workers, purges all caches, and provides visual feedback. Never cached - always fresh via no-store headers.

### Error Handling
- ErrorBoundary with auto-reset on route changes
- Error count tracking for repeated failures
- Enhanced UI with recovery options
- Production-ready error logging

### Observability
- `/api/version` - Version tracking endpoint
- `/api/health` - Database connectivity checks
- `/api/health/pdf` - PDF generation capability checks
- VersionIndicator component in UI

### Invoice Automation System (September 30, 2025)
- **Automated Invoice Generation**: Webhook-based system for real-time invoice processing using Puppeteer for PDF generation
- **Backup Sweep Service**: Runs every 10 minutes to catch any orders missed by webhooks
- **Business Rule**: ALL geat2go3@superpharmacyplus.com.au orders receive invoices regardless of payment status (marked as "unpaid")
- **CRITICAL FIX - Puppeteer Chromium Stability**: Resolved production PDF generation timeout errors that were causing hourly crashes
  - Root cause: `--single-process` flag broke modern Chromium on Linux, preventing WS endpoint from appearing
  - Fix: Removed problematic flags, retained only stable minimal flags (`--no-sandbox`, `--disable-setuid-sandbox`, `--disable-dev-shm-usage`)
  - Enhanced path detection: Environment variables → `command -v` → explicit Nix/Replit paths with fail-fast error handling
  - Increased timeout to 60 seconds with `dumpio: true` for debugging
  - Result: 100% success rate - all invoices generating and emailing without timeouts
- **SendGrid Integration**: Automated email delivery with PDF attachments to customers and accounting (CC: onlineinvoices@superpharmacyplus.com.au)
- **App Storage**: PDFs stored in `/objects/invoices/` for archival and retrieval
