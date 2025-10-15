# OSCAR - Order Fulfillment Management System

## Overview
OSCAR (Online Collaboration, Scanning Automation, Centralized Reporting, Actionable Alerts, Resource Management) is a comprehensive React-based warehouse management application. Its primary purpose is to streamline order verification and fulfillment operations by integrating with the BigCommerce API. Key capabilities include order search, barcode scanning for product verification, fulfillment tracking, and robust data storage for orders and logs. The project aims to enhance efficiency and accuracy in warehouse management, providing a complete workflow from order search to completion confirmation with superhero-themed branding.

### Recent Updates (Oct 15, 2025)
- **B2B Quote Shipping Automation** (FULLY FUNCTIONAL):
  - **Automated Shipping Application**: Successfully implemented programmatic shipping rate application using BigCommerce B2B dedicated endpoint: `PUT /api/v3/io/rfq/{quoteId}/shipping-rate`
  - **Complete Workflow**: Fetches shipping rates → Selects best method based on rules → Applies via API → Updates quote status to 'sent' → Sends email to customer
  - **Email Integration**: Corrected email endpoint (`/api/v3/io/rfq/emails`) with proper payload format, extracts customer email from quote details for successful delivery
  - **Smart Retry Logic**: Retries failed automation attempts (not just successful ones), only skips quotes with successful logs or existing shipping
  - **GST-Inclusive Calculation**: Correctly handles Australian GST by calculating totalAmount = grandTotal + shipping (both already include 10% tax)
  - **Shipping Management**: Apply shipping with PUT endpoint, remove with `DELETE /api/v3/io/rfq/{quoteId}/shipping-rate`
  - **Verified & Production Ready**: Tested end-to-end with real quotes, confirmed shipping persists, totals calculate correctly, and emails send successfully
- **B2B Quote Polling Service**:
  - **Automated Quote Detection**: Implemented polling-based detection for new B2B quotes (5-minute interval) to work around BigCommerce B2B's lack of webhook support
  - **Full Pagination Support**: Fetches ALL quotes across multiple pages (250/page limit) to prevent missing quotes when multiple pages exist
  - **Robust Error Handling**: Returns null on API failures and preserves poll time window to prevent missed quotes during outages
  - **24-Hour Lookback**: Initializes with 24-hour lookback window on first startup to catch recent quotes
  - **Async Startup**: Uses setImmediate() for non-blocking server initialization
  - **Automation Integration**: Seamlessly triggers B2BAutomationService for detected quotes while preventing duplicate processing
- **B2B Automation Email Tracking**:
  - **Email Status Logging**: Added comprehensive email tracking fields to B2B automation logs (emailSent, emailSentAt, emailError, recipientEmail)
  - **Result Capture**: Updated sendQuoteEmail() to return success/failure status with timestamp and error details
  - **Service Integration**: B2B automation service now captures and logs email sending results for quote notifications
  - **Enhanced UI**: Activity logs display email status with visual badges, timestamps, recipient information, and error messages
  - **Clear Distinction**: Separates quote emails (to customers) from notification emails (to admins) for manual intervention

### Recent Updates (Oct 13, 2025)
- **Role-Based Access Control (RBAC) System**:
  - **Permission-Based Authorization**: Implemented granular permission system replacing legacy admin/user role checks
  - **Custom Roles**: Create and manage roles with specific permission sets via `/admin/roles` UI
  - **Permission Categories**: Organized permissions by feature area (admin, orders, b2b, analytics, etc.)
  - **User Role Assignment**: Updated user management to assign custom roles to users alongside legacy role field for backward compatibility
  - **Authorization Middleware**: New `requirePermission()` and `requireAnyPermission()` middleware functions for protecting routes
  - **Database Schema**: Added `roles` and `rolePermissions` tables with proper foreign key relationships
  - **Permissions Set**: Defined comprehensive permission set including `admin:manage_users`, `admin:manage_roles`, `orders:view`, `orders:fulfill`, `b2b:manage_quotes`, `analytics:view`, etc.
  - **Legacy Compatibility**: Maintains backward compatibility - users with legacy `admin` role automatically receive all permissions

### Recent Updates (Oct 10, 2025)
- **B2B Quote Automation System** (v1.1.11):
  - **Automated Quote Processing**: Implemented webhook-based automation for storefront-created B2B quotes with intelligent shipping selection
  - **Smart Shipping Rules**: Configurable shipping selection strategies (cheapest, fastest, preferred carrier) with filtering for excluded methods and max cost limits
  - **Auto-Email Functionality**: Automatic quote email delivery to customers after successful processing
  - **Manual Intervention Alerts**: Email notifications when quotes require manual attention (no shipping rates, filtered out all options)
  - **Activity Logging**: Comprehensive audit trail tracking all automation attempts with status, shipping methods, processing time, and error details
  - **Admin Configuration UI**: Full-featured settings page in Admin Tools for managing automation rules and viewing processing logs
  - **Email Service Architecture**: Dedicated `email-service.ts` for general email sending, separate from invoice-specific emails

### Recent Updates (Oct 9, 2025)
- **B2B Quote Tax & Variant Fixes** (v1.1.10):
  - **GST Double-Taxation Fix**: Fixed BigCommerce B2B displaying incorrect totals by setting `taxTotal: 0` for GST-inclusive pricing. Previously, B2B was adding tax on top of already GST-inclusive prices, causing incorrect grand totals.
  - **Variant Product ID Fix**: Corrected product ID extraction for variant SKUs to use parent product ID instead of variant ID, fixing "Product not found" errors in shipping calculations.
  - **Variant Options Format Fix**: Updated option field names to match BigCommerce B2B API (`optionName`, `optionValue`) instead of incorrect names (`optionDisplayName`, `optionValueId`), ensuring proper variant selection display.
  - **Frontend Options Display**: Enhanced quote list to display variant options correctly for both BigCommerce-sourced and extraction-sourced quotes.
- **B2B Quote Variant Options & Shipping Fix**: 
  - Fixed option mapping structure in shipping calculation (changed `optionValue` to `optionValueId`)
  - Added SKU-to-options lookup function that automatically fetches variant options when SKU is identified
  - Modified shipping calculation to UPDATE existing quotes (PUT) instead of creating new ones (POST) when `existingQuoteId` is provided
  - Enhanced frontend to fetch variant options for extracted SKUs that lack options
  - Ensures proper option handling throughout the quote creation flow
- **B2B Quote Email Fix**: Fixed quote email sending endpoint to match BigCommerce B2B API documentation. Changed endpoint URL, authentication header, request body structure, and template name to "Database with checkout button". Version updated to 1.1.9.
- **B2B Quote Title Enhancement**: Added "title" field to B2B quote creation and updates, using the reference number as the title. This improves quote display in BigCommerce admin interface per BigCommerce B2B API documentation. Version updated to 1.1.8.

### Previous Updates (Oct 8, 2025)
- **B2B Catalog Authentication Migration**: Migrated B2B product catalog endpoints from V2 Management API (authToken) to B2B Storefront API (Bearer token). This ensures proper `option_values` retrieval for product variants, fixing the "Quick add" variant undefined options issue.
- **Unified B2B V3 Token Implementation**: Corrected token usage across shipping and B2B endpoints. The B2B V3 access token (`BIGCOMMERCE_V3_B2B_ACCESS_TOKEN`) is unified and works for both Store API and B2B API endpoints. Fixed variable naming inconsistencies (`b2bApiToken` → `b2bAccessToken`).

### Previous Updates (Sept 30, 2025)
- **BigCommerce API Error Handling**: Resolved 400 errors when fetching orders by implementing robust error handling for invalid order IDs (404/400 status codes)
- **Variant Sync Fix**: Updated 6,269 products with missing variant options to prevent B2B quote calculation errors
- **Delayed Order Processor**: Enhanced error handling to gracefully handle non-existent orders without throwing errors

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
- **Barcode Scanning**: Real-time input, product verification, quantity tracking, supporting keyboard and camera scanning. Optimized for UPC/EAN.
- **Fulfillment Tracking**: Progress monitoring, error handling, manual overrides, auto-completion, draft saving.
- **Data Storage**: PostgreSQL for orders, fulfillment logs, and session data.
- **Authentication**: Replit Auth with email/password fallback and authorized user management.
- **Role-Based Access Control (RBAC)**: Granular permission system with custom role management, permission-based authorization middleware, and feature-level access control replacing legacy admin/user roles.
- **Progressive Web App (PWA)**: Enhanced mobile/desktop installation, offline functionality, background sync, push notifications, persistent storage, automatic updates, and comprehensive service worker caching strategies. Includes an emergency recovery system.
- **Image Gallery**: Modal with zoom, navigation, and multiple image support.
- **Performance Dashboard**: Team metrics, activity timeline, leaderboard, and analytics.
- **Pick List Management**: Creation, tracking, item scanning, export, print, and Slack integration.
- **B2B Quotes**: Management system with email parsing, AI extraction, BigCommerce B2B API integration for companies, products, and shipping. Includes comprehensive search and filter, email confirmation modal with templates, and Australian GST tax calculation.
- **B2B Quote Automation**: Polling-based quote detection (5-minute interval) with full pagination support, automated shipping selection, configurable rules (cheapest/fastest/preferred carrier), excluded methods filtering, auto-email delivery, manual intervention alerts, and robust error handling to prevent missed quotes.
- **Error Handling**: Playful Error Mascot system and ErrorBoundary with auto-reset.
- **Micro-Interactions**: Animated components and visual feedback.
- **Analytics**: Real-time order fulfillment metrics, performance trends, and BigCommerce sales data.
- **Roster Management**: Tanda API integration for weekly schedule display.
- **AP Manifest Correction**: CSV upload for Australia Post weight discrepancy reports.
- **Refund System**: Individual item and full order refund processing.
- **Automated Sync System**: Background synchronization of products and orders with BigCommerce API (V3 Catalog API). Includes variant sync, 3-month order data limit, and preservation of local manual order flags.
- **Invoice Automation System**: Webhook-based PDF invoice generation using Puppeteer, backup sweep service, SendGrid integration for email delivery, and PDF storage.
- **Fast Movers Analytics**: Sales volume tracking and product ranking system with preset filters (last 30 days, last month, this month, YTD, all time) and A4 print formatting for ordering decisions.
- **Observability**: `/api/version`, `/api/health`, `/api/health/pdf` endpoints.

### Design Principles
- **UI/UX**: Clean, responsive, superhero-themed design with intuitive navigation and blue highlights.
- **Modularity**: Reusable and maintainable components.
- **Performance**: Highly optimized with sub-second response times, leveraging local database caching.
- **Security**: Secure authentication, password management, and protected API endpoints.
- **Scalability**: PostgreSQL designed for growing data volumes with efficient indexing and batch operations.
- **Reserved VM Optimizations**: Database connection pooling, environment-aware cookie security, and increased timeouts for stability.

## External Dependencies
- **BigCommerce API**: 
  - REST API v2 (orders, products, shipments)
  - **B2B V3 Access Token** (`BIGCOMMERCE_V3_B2B_ACCESS_TOKEN`): Unified token that works for both Store API endpoints and B2B API endpoints
    - B2B Management API v3 (companies, quotes, addresses, RFQ emails) - uses `X-Auth-Token` header
    - B2B Storefront API v2 (catalog products with option_values) - uses `Authorization: Bearer` header
    - Store API v3 (checkouts, consignments, carts) - uses `X-Auth-Token` header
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
- **Puppeteer**: Headless Chrome for PDF generation.