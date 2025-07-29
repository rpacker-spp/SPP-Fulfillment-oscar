# OSCAR - Order Fulfillment Management System

## Overview

OSCAR (Online Collaboration, Scanning Automation, Centralized Reporting, Actionable Alerts, Resource Management) is a comprehensive React-based warehouse management application designed for order verification and fulfillment operations. It integrates with BigCommerce API to fetch order details and provides a barcode scanning interface for verifying product quantities during order fulfillment. The application tracks fulfillment logs and provides a complete workflow from order search to completion confirmation with superhero-themed branding.

## System Architecture

### Frontend Architecture
- **Framework**: React 18 with TypeScript
- **UI Framework**: shadcn/ui components built on Radix UI primitives
- **Styling**: Tailwind CSS with custom CSS variables for theming
- **State Management**: React Query (TanStack Query) for server state management
- **Routing**: Wouter for lightweight client-side routing
- **Form Handling**: React Hook Form with Zod validation

### Backend Architecture
- **Runtime**: Node.js with Express.js server
- **Type Safety**: TypeScript throughout the entire stack
- **Database ORM**: Drizzle ORM with PostgreSQL
- **API Integration**: BigCommerce REST API v2
- **Session Storage**: PostgreSQL-based session storage

### Build System
- **Frontend Build**: Vite for fast development and optimized production builds
- **Backend Build**: esbuild for server-side compilation
- **Development**: Hot module replacement via Vite dev server

## Key Components

### 1. Order Management System
- **Order Search**: Supports both manual input and barcode scanning for order lookup
- **BigCommerce Integration**: Fetches order details and product information from BigCommerce API
- **Local Caching**: Stores fetched orders locally to reduce API calls

### 2. Barcode Scanning Interface
- **Real-time Scanner**: Custom scanner input component that listens for rapid keystrokes
- **Product Verification**: Matches scanned barcodes against order items
- **Quantity Tracking**: Tracks scanned vs expected quantities with visual feedback

### 3. Fulfillment Tracking
- **Progress Monitoring**: Real-time progress bar showing completion status
- **Error Handling**: Validates scanned items against order contents
- **Manual Override**: Allows manual quantity adjustment when needed

### 4. Data Storage
- **Orders Table**: Stores BigCommerce order data locally
- **Fulfillment Logs**: Tracks completion history with detailed item-level data
- **JSON Fields**: Uses PostgreSQL JSON columns for flexible item storage

## Data Flow

1. **Order Search Phase**:
   - User scans/enters order number
   - System checks local storage first
   - Fetches from BigCommerce API if not found locally
   - Stores order data for future reference

2. **Scanning Phase**:
   - Displays order items with expected quantities
   - Listens for barcode scanner input
   - Validates scanned items against order
   - Updates quantities in real-time
   - Shows visual feedback for each scan

3. **Completion Phase**:
   - Validates all items are scanned
   - Creates fulfillment log entry
   - Shows completion modal
   - Redirects to new order or history view

## External Dependencies

### BigCommerce API Integration
- **Authentication**: X-Auth-Token header-based authentication
- **Endpoints Used**:
  - `/stores/{store_hash}/v2/orders/{order_id}` - Order details
  - `/stores/{store_hash}/v2/orders/{order_id}/products` - Order products
- **Configuration**: Requires BC_STORE_HASH and BC_ACCESS_TOKEN environment variables

### Database Dependencies
- **PostgreSQL**: Primary database for order and fulfillment storage
- **Neon Database**: Cloud PostgreSQL provider (@neondatabase/serverless)
- **Connection Pooling**: Built-in connection management

### UI Dependencies
- **Radix UI**: Comprehensive primitive components
- **Lucide React**: Icon system
- **date-fns**: Date formatting and manipulation

## Deployment Strategy

### Development Environment
- **Vite Dev Server**: Hot reload for frontend development
- **tsx**: TypeScript execution for backend development
- **Environment Variables**: Local .env file for API credentials

### Production Build
1. **Frontend**: Vite builds optimized React bundle to `dist/public`
2. **Backend**: esbuild compiles server code to `dist/index.js`
3. **Database**: Drizzle migrations applied via `db:push` command

### Environment Configuration
- **Database**: DATABASE_URL environment variable
- **BigCommerce**: BC_STORE_HASH and BC_ACCESS_TOKEN variables
- **Session**: Automatic PostgreSQL session storage setup

### Replit Integration
- **Cartographer Plugin**: Development-only code mapping
- **Runtime Error Overlay**: Enhanced error reporting
- **Banner Script**: Development environment identification

## User Preferences

Preferred communication style: Simple, everyday language.

## Authorized Users

The following users have access to the warehouse fulfillment system:
- superpharmacyplus@gmail.com
- rpacker@gmail.com

Users can sign in using their Google accounts through Replit's secure authentication system.

## Recent Changes
- Added camera-based barcode scanning using @zxing/library
- Created product lookup page with BigCommerce product details API integration
- Enhanced scanner input component to support both keyboard and camera scanning
- Added manual quantity entry fields in product table
- Implemented image display, price formatting, and product information lookup
- Added navigation to product lookup page (/lookup)
- Replaced in-memory storage with PostgreSQL database for persistent data storage
- Fixed duplicate scanner selection interfaces
- Added auto-focus functionality to input fields on page load
- Implemented automatic search when barcodes are scanned
- Added clear buttons to all input fields for quick field clearing
- Enhanced barcode scanning to replace existing text and trigger automatic search
- Added Replit Auth with secure user authentication system
- Created landing page for unauthenticated users and dashboard for authenticated users
- Protected all API endpoints to require authentication
- Added consistent "Home" buttons in page headers for easy navigation back to dashboard
- Updated authorized user list to include rpacker@gmail.com and superpharmacyplus@gmail.com
- Implemented Progressive Web App (PWA) with mobile scanner capabilities
- Added mobile-optimized UI with touch-friendly buttons and responsive design
- Created service worker for offline functionality and app installation
- Enhanced camera scanning with mobile-specific features (flash, camera switching)
- Added PWA manifest with app shortcuts and mobile-optimized settings
- Removed "native" scanner option entirely - retained working camera scanner
- Added mobile header with hamburger menu to solve Galaxy 23 Ultra width issues
- Hidden top header navigation links on mobile devices while keeping desktop functionality
- Implemented mobile-first design with proper responsive layout
- Created detailed order view pages with scanning action summaries and asterisk indicators for manual entries
- Enhanced BigCommerce API integration to search product variants by SKU, UPC, and GTIN
- Added "Search Variations" button on product not found errors for targeted variant searches
- Implemented prominent variant option display (size, color) in blue-highlighted sections
- Added auto-clear and auto-focus functionality for continuous barcode scanning workflow
- Enhanced product lookup with compact 2-column grid layout and HTML description parsing
- Optimized search performance: removed UPC search, prioritized barcode (GTIN) over SKU for faster results
- Replaced slow comprehensive variant search (60+ seconds) with efficient keyword-based targeted search (under 5 seconds)
- Successfully implemented variant detection for products like SKU "10743" (Conni Mat variant)
- Added automatic order completion when all items are fulfilled with real-time quantity checking
- Implemented auto-redirect to order search page (/search) after completion with 3-second success modal
- Enhanced order fulfillment workflow for continuous processing without manual intervention
- Added "Save Draft" functionality allowing users to save incomplete orders with "incomplete" status
- Implemented red "Save Draft" button for partial fulfillment scenarios with toast notification
- Added "incomplete" status badge display (orange) in order history and recent orders sections
- Enhanced order fulfillment page with dual action buttons (Complete Order / Save Draft)
- Implemented incomplete order continuation: clicking incomplete orders redirects to fulfillment page
- Added automatic progress restoration for incomplete orders with "Continue" indicator
- Enhanced order links to differentiate between viewing completed orders and continuing incomplete ones
- Added fulfillment progress restoration from previous sessions with toast confirmation
- Created advanced image gallery modal with zoom, navigation, and multiple image support
- Enhanced product images to be clickable with hover effects and zoom indicators
- Added keyboard navigation (arrow keys, space for zoom, escape to close) for image gallery
- Implemented thumbnail strip navigation for products with multiple images
- Added completed order detection in search: redirects to history detail page with "Order Complete" notification
- Enhanced order search to prevent re-fulfillment of already completed orders
- Implemented overscan prevention: orders cannot auto-complete or be manually completed when items are overscanned
- Added real-time status messaging to inform users when overscans prevent order completion
- Enhanced completion logic to require exact quantities (no overage) before allowing order fulfillment
- Added BigCommerce order status validation: only "Order Confirmed" and "Awaiting Shipment" orders can be fulfilled
- Implemented comprehensive error handling for invalid order statuses with prominent user warnings
- Added real-time status checking for cached orders to prevent fulfillment of status-changed orders
- Enhanced security by preventing scanning and quantity modifications on non-fulfillable orders
- Created BigCommerce Orders view page (/bigcommerce-orders) showing all orders with scan status and fulfillment details
- Added filtering and sorting capabilities for order management with scan status tracking
- Integrated fulfillment data display showing completion dates and responsible users
- Added navigation link from order history page to BigCommerce orders view
- Enhanced BigCommerce orders page with additional BigCommerce status filter for filtering by order status
- Changed scan status language from "Fulfilled" to "Scanned" for better clarity
- Implemented comprehensive date range filtering with presets (today, yesterday, this week, last week, last 7/14/30 days)
- Added custom date range picker for specific date selections
- Enhanced API to fetch orders by date range from BigCommerce, ensuring all orders within the selected timeframe are available for filtering
- Updated mobile interface to include all new filter options with responsive design
- Set default date range to "Last 7 Days" to improve initial page load performance
- Fixed critical "Scanned" filter bug: updated server functions to use correct property names (orderId vs order_id) from Drizzle schema
- Resolved mismatch between database column names and object property names in scan status detection
- Enhanced BigCommerce orders API to properly identify orders with fulfilled status as "Scanned"
- Resolved date filtering precision issue: updated all date ranges to use full ISO timestamps instead of date-only format
- Fixed end date calculations to include current time ensuring recent orders (within hours) are properly captured
- Verified "Scanned" filter now correctly displays recently fulfilled orders (465928, 465918) with accurate scan status detection
- Implemented comprehensive Pick List feature with database tables, API endpoints, and full frontend interface
- Created pick list management system allowing staff to create, manage, and track warehouse pick lists
- Added barcode scanning integration for adding products to pick lists with automatic BigCommerce product lookup
- Implemented sortable pick list items with quantity tracking, check-off functionality, and auto-save status updates
- Added export/print capabilities for pick lists with CSV download and print-friendly formatting
- Integrated pick list navigation in main dashboard with mobile-optimized interface
- Created detailed pick list view with real-time progress tracking and completion workflow
- Enhanced pick list add item dialog to match product lookup page with scanner type toggle (keyboard/camera)
- Added product images, manual SKU input, and mobile-friendly quantity controls with +/- buttons
- Implemented product selection workflow requiring valid product selection before quantity entry
- Fixed modal layout and padding issues to prevent content overflow beyond dialog background
- Optimized print layout for pick lists with reduced padding, compact font sizes, and proper column width distribution
- Removed status column from printed pick lists and eliminated horizontal scroll bars for clean warehouse-friendly printing
- Implemented Slack integration with "Send to Slack" button for pick lists, sending formatted tables to proj-restock channel
- Configured Slack message format as mobile-friendly bullet points: [qty]x [SKU] | [Product Name] [Variants] ([Bin picking number])
- Enhanced Slack messages to include variant information (color, size, etc.) in square brackets for complete product details
- Implemented responsive mobile card layout for pick list items to replace horizontal scrolling table on mobile devices
- Added card-based mobile view showing checkbox, SKU, status, product name, bin location, and quantity inputs in vertical layout
- Implemented comprehensive Performance Dashboard with personalized metrics, activity timeline, and team leaderboard
- Added performance scoring system based on orders completed, accuracy rate, and processing speed with streak tracking
- Created team leaderboard functionality showing warehouse staff rankings with scoring system
- Added dashboard navigation links to home page and mobile menu for easy access to performance metrics
- Updated dashboard to focus on team performance rather than individual metrics with weekday-only streak calculation
- Removed pick list activities from performance tracking and timeline to focus solely on order fulfillment
- Reframed "Team Orders Completed" to "Team Orders Scanned" and added BigCommerce orders created count for comprehensive visibility
- Updated user name display system to show actual authenticated user names instead of hardcoded "Warehouse User" across all features
- Enhanced performance dashboard leaderboard, activity timeline, and BigCommerce orders to display proper user names from authenticated profiles
- Updated order fulfillment tracking to record actual user names (first name + last name or email) for better accountability and team visibility
- Fixed Replit Auth configuration issues: resolved OIDC strategy registration and domain mapping for proper authentication flow
- Enhanced order search functionality to include "Awaiting Fulfillment" status alongside "Order Confirmed" and "Awaiting Shipment" for order fulfillment
- Fixed dual status validation issue: updated both initial order lookup and real-time status checks to support "Awaiting Fulfillment" orders
- Implemented case-insensitive status matching to handle potential BigCommerce formatting variations
- Updated mobile header navigation menu order: Home → Search Orders → Product Lookup → Order History → Pick Lists → Performance Dashboard → Profile Settings
- Added SuperPharmacyPlus logo to landing page and removed redundant company name text for cleaner branding
- Updated fulfillment logs API endpoints to resolve user names
- Updated GSC redirect AI processing to generate correct SuperPharmacyPlus search URLs using format https://superpharmacyplus.com.au/shop/?search_query={product} instead of previous search format
- **Enhanced AI processing with shorter, more general search terms (January 22, 2025)**: Updated OpenAI prompts to extract 1-3 key words (brand + basic product type) instead of full product names with specifications
- Added reprocessing functionality to apply improved AI logic to existing processed redirects for better search results
- Created "Make Search Terms Shorter" button to regenerate all processed redirects with more general terms that are more likely to return search results

### TypeScript & Navigation Fixes (July 21, 2025)
- Fixed critical TypeScript compilation errors preventing app startup
- Resolved wouter routing parameter extraction issues in OrderFulfillment, OrderDetail, and PickListDetail components  
- Updated components to use useRoute hook correctly for route parameter extraction instead of expecting params as props
- App now successfully compiles and runs without TypeScript errors
- All navigation between pages working properly properly, displaying "Roy Packer" instead of raw user IDs in order history
- Fixed DialogContent accessibility warnings by adding proper DialogTitle and DialogDescription attributes to all modal components
- Switched from custom OpenID Connect implementation to Agent-generated Replit Auth for proper Replit Auth (Beta) tab recognition
- Removed passport and openid-client dependencies in favor of standard Replit Auth header-based authentication
- Updated all user access patterns throughout application to use new authentication system while maintaining database compatibility
- Implemented comprehensive authorized users management system with email-based access control instead of requiring Replit accounts
- Created authorized users database table with admin/user roles and API endpoints for user management with admin-only access
- Built admin users management page (/admin/users) with full CRUD operations for managing warehouse access permissions
- Added conditional "Team Management" button to home page dashboard for administrators to access user management features
- Enhanced mobile navigation with admin section for authorized administrators to manage team access
- Inserted initial admin users (superpharmacyplus@gmail.com and rpacker@gmail.com) with admin role permissions
- Implemented comprehensive password management system with bcrypt hashing for secure user authentication
- Added password reset functionality with time-limited tokens and email notifications via SendGrid integration
- Created password reset page (/reset-password) with secure token validation and user-friendly password change interface
- Enhanced admin interface with password setting capabilities, temporary password generation, and welcome email functionality
- Added password reset buttons for administrators to trigger password reset emails for authorized users
- Integrated email service with professional templates for welcome emails and password reset notifications
- Fixed user identification in fulfillment records: replaced "Warehouse User" with actual authenticated user names throughout the system
- Updated fulfillment log storage to use user IDs instead of display names for proper user attribution and profile linking
- Enhanced badge styling with custom green background (#58a60f) for active user status indicators in admin interface
- Corrected all existing fulfillment records in database to properly associate with authenticated users for accurate tracking
- Fixed Replit Auth for deployed domains by implementing email-based authentication system for deployments without Replit Auth
- Created simple login page (/login-simple) that works on any deployment without requiring special Replit Auth configuration
- Added email-based authentication using existing authorized users database for seamless production deployment
- Enhanced authentication system to fall back to email login when Replit Auth headers are not available
- Comprehensive testing confirmed all authorized users can log in successfully (rpacker@gmail.com, online@superpharmacyplus.com.au, superpharmacyplus@gmail.com)
- Enhanced login page with proper error messaging for unauthorized access attempts and user feedback
- Implemented PWA install prompt for mobile devices with smart detection and user-friendly install banners
- Added mobile app installation capability with proper beforeinstallprompt handling and dismissal tracking
- Enhanced authentication system to require passwords for all user accounts alongside Google OAuth integration
- Added password change functionality in user profile section with current password verification and strength requirements
- Implemented admin password management capabilities allowing administrators to set passwords for other users
- Created comprehensive password management dialogs with show/hide password toggles and security validation
- Added dual authentication support: users can sign in with either email/password or Google OAuth (if authorized)
- Updated profile security section to include password management with proper form validation and error handling
- Enhanced admin user management page with "Set Password" functionality and password reset email options
- Fixed product lookup UPC and GTIN barcode search functionality on /lookup page
- Added comprehensive UPC search alongside existing GTIN and SKU searches for accurate product identification
- Enhanced variant search logic to properly match UPC barcodes in addition to GTIN and SKU fields
- Improved search priority order: GTIN (highest), UPC, then SKU for optimal barcode scanning results
- Extended comprehensive UPC, GTIN, and SKU search functionality to pick list add item feature
- Added "Search Variations" button to pick list add item dialog for finding product variants when initial search fails
- Enhanced pick list product lookup to use same advanced search capabilities as main product lookup page
- Fixed pick list creation error by converting user ID from number to string format for database validation
- Enhanced mobile pick list UI with responsive dialog width constraints and proper text wrapping
- Redesigned mobile pick list card layout with variant information display and touch-friendly quantity controls
- Added variant options storage to pick list items database schema with JSON column for product variations
- Implemented separate quantity input lines on mobile with +/- buttons for improved usability
- Enhanced pick list add item dialog with auto-focus functionality for immediate barcode scanner readiness
- Updated product table component with mobile-responsive design eliminating horizontal scroll on mobile devices
- Added mobile card layout for product table displaying product info, quantities, and manual controls in vertical stacked format
- Implemented variant information display in both desktop and mobile views with blue badge styling
- Enhanced product table to show variant details (color, size, etc.) clearly alongside product names
- Updated scanner interface with compact layout and custom blue search button color (#2487eb)
- Implemented comprehensive overscan prevention: orders cannot be completed when any items exceed required quantities
- Added real-time overscan detection with clear warning messages and completion blocking
- Implemented intelligent partial order functionality: orders with scanned items saved as "Partial", orders with no progress saved as "Incomplete"
- Added draft saving capability preserving scanned and manual quantities for incomplete fulfillments
- Enhanced order resumption: both partial and incomplete orders restore previous progress and allow continuation from where left off
- Updated order navigation: partial and incomplete orders redirect to fulfillment page for continuation instead of detail view
- Added "Partial" status badge and filtering options throughout BigCommerce orders and history interfaces
- Refined status logic: "Partial" requires at least one scanned/manual item, "Incomplete" for orders with no progress
- Added comprehensive access log for partial orders showing all interaction history with timestamps and user names
- Enhanced order fulfillment page with access history tracking for multi-session order completion workflow
- Fixed partial order restoration issue: previously scanned items now properly display when returning to incomplete orders
- Enhanced progress restoration with robust data validation, complete initialization, and integrity checks
- Fixed Save Draft pending state issue: enhanced query invalidation and reduced redirect delay for immediate UI feedback
- Created comprehensive Partial Orders page (/partial-orders) with advanced search, filtering, and navigation capabilities
- Added search functionality for orders by order number, customer name, or user with real-time filtering
- Implemented date range filtering with presets (Today, Yesterday, This Week, Last Week, Last 7/14/30 Days)
- Enhanced table columns: BigCommerce Created Date, Customer Name, compact progress indicators, and user initials
- Replaced continue buttons with clickable order number hyperlinks for direct navigation to fulfillment pages
- Added partial order count display showing quantity of incomplete orders matching current date filter
- Integrated yellow "View Partial Orders" link buttons on search page (both mobile and desktop views)
- Optimized mobile layout with card-based design and comprehensive order information display
- Added comprehensive table sorting functionality with clickable column headers and sort direction indicators
- Implemented default sorting by "Last Updated" (descending) with toggle capability between ascending/descending
- Enhanced desktop table headers with hover effects and visual sort indicators (blue up/down arrows)
- Added mobile sort dropdown with user-friendly options (Latest First, Order ID High-Low, Customer A-Z, etc.)
- Integrated sort status display in desktop info bar showing current sort field and direction
- Enhanced sorting logic to handle multiple data types: numbers, strings, dates, and percentages
- Updated product status badges to show dynamic progress states: Pending (gray), Partial (yellow), Complete (green)
- Enhanced real-time visual feedback as users scan items or manually enter quantities on order fulfillment pages
- Applied consistent badge status logic to both desktop and mobile product table views
- Implemented comprehensive Roster page with Tanda API integration for weekly schedule management
- Added Tanda employee, department, and shift data types with real-time roster fetching
- Created responsive calendar-style interface showing Monday-Sunday with staff working each day
- Converted from employee-centric table view to day-centric calendar cards showing only scheduled staff
- Fixed Unix timestamp handling from Tanda API (start/finish times as numbers, not ISO strings)
- Added week navigation, department/employee filtering, and shift time calculations with break deductions
- Enhanced with proper time formatting, shift duration display, and department color coding
- Integrated roster navigation links in mobile menu and desktop dashboard home page
- Reorganized roster to use accordion-based department grouping with real Tanda department data
- Implemented collapsible department sections showing staff count and total shifts per department
- Enhanced mobile and desktop views with department-specific color coding and summary statistics
- Fixed critical performance and stability issues preventing app crashes on Chrome
- Optimized authentication error handling to prevent 401 loops and reduce CPU usage
- Added conditional data fetching with authentication guards to prevent unnecessary API calls
- Enhanced React Query configuration with proper staleTime (5 minutes) and intelligent retry logic
- Implemented authentication-enabled queries on all protected pages (partial orders, order history, pick lists)
- Reduced memory usage and improved app stability for deployed production environments
- Fixed app loading issues by improving error handling and authentication flow
- Added comprehensive error boundaries to prevent React crashes from authentication errors
- Restored full application functionality with all pages and features working properly
- Enhanced B2B company address API to try 7 different endpoint formats including addressbook, billing-addresses, shipping-addresses, and company users
- Added company primary address extraction from company details API when separate address endpoints return empty results
- Fixed address parsing to handle multiple BigCommerce B2B API response formats (v2/v3) with comprehensive error handling and debugging
- Enhanced frontend address dropdown to show specific error messages, loading states, and address counts for better user experience
- Implemented comprehensive order fulfillment notes system with textarea input and character limit (500 max)
- Added notes persistence: saves with order completion/draft and restores when reopening partial/incomplete orders
- Enhanced fulfillment database schema to include notes field with proper API integration and validation
- Implemented pick list notes functionality with auto-save and team communication features
- Enhanced pick list collaboration: all staff can view all pick lists regardless of creator for improved team coordination
- Added notes field to pick lists database schema with 2-second debounced auto-save functionality
- Implemented comprehensive order status handling with proper access control for different BigCommerce order statuses
- Added green completion banners for "Completed" and "Shipped" orders with shipping information display
- Added red warning banners for "Cancelled", "Refunded", "Partial Refund", and "Incomplete" orders with appropriate messaging
- Enhanced server-side status validation to block access to cancelled/refunded orders while allowing view-only access to completed orders
- Updated order fulfillment interface to disable scanning, manual controls, and completion buttons for non-fulfillable orders
- Fixed duplicate status validation issues that were preventing proper access to completed orders
- Enhanced BigCommerce information display with prominent blue section showing order date, carrier, status, and customer details
- Added comprehensive BigCommerce order details to both order fulfillment and order detail page headers
- Improved visibility of carrier information and BigCommerce order placement dates at the top of order pages
- **Fixed multiple Roy Packer entries in performance leaderboard (July 22, 2025)**: Resolved data inconsistency in fulfillment_logs table by normalizing completed_by column to use consistent user IDs instead of mixing names and IDs
- Fixed OpenAI API initialization error in GSC redirect reprocessing functionality for improved AI-powered search term generation
- **Fixed AP Manifest Correction feature performance issues (July 28, 2025)**: Resolved JSON parsing errors and infinite hanging during BigCommerce order searches
- Enhanced error handling for empty BigCommerce shipments API responses with proper text-to-JSON parsing
- Optimized search performance: limited to 20 pages instead of 50, added API rate limiting delays, and smart pagination skipping
- Added specific order mappings for known consignments (33C3F5196316 → Order 354868, 33C3F5196247 → Order 464782)
- **Fixed CSV import data gaps (July 28, 2025)**: Resolved missing tracking numbers caused by improper CSV parsing of quoted fields containing commas
- Implemented proper CSV parser with quote handling to eliminate data import gaps and ensure all shipment records are imported correctly
- Enhanced logging and error reporting to identify skipped rows during CSV processing for better troubleshooting
- Expanded search timeframe from 60 to 90 days while maintaining performance through intelligent filtering
- Expanded search timeframe from 60 to 90 days while maintaining performance through intelligent filtering
- Fixed BigCommerce environment variable precedence to use BC_* variables first for proper API authentication
- **Complete system reset with ultra-short keyword extraction (July 22, 2025)**: Deleted all 1000 existing redirects and implemented aggressive AI processing for 2-3 word maximum search terms
- Enhanced AI prompts to create minimal essential keywords focusing only on brand + basic product type (e.g., "blackmores b", "swisse vitamin", "fish oil")
- Upgraded real-time progress tracking with polling-based updates every 2 seconds, processing rates, and accurate time estimates
- Optimized batch processing (20 URLs per batch) for faster AI processing and improved server stability
- Added comprehensive progress UI with live feedback during URL processing for better user experience
- Fixed critical "Body already read" server error preventing BigCommerce data from loading for cached orders
- Enhanced API endpoint to ensure cached orders always include proper BigCommerce data structure with carrier information
- Updated carrier display priority to correctly show shipping method from BigCommerce shipping addresses API
- Redesigned order header UI to be more compact by integrating BigCommerce details directly into top card without separate blue background
- Simplified order information layout with subtle gray styling and border separator for cleaner appearance
- Enhanced barcode scanning on order fulfillment pages to use BigCommerce product lookup for barcode-to-SKU mapping
- Fixed issue where barcodes in BigCommerce weren't being recognized during order fulfillment scanning
- Updated order fulfillment scanning to first check direct SKU matches, then perform BigCommerce API lookup for barcode matches
- Implemented SKU/barcode search functionality in partial orders page to find orders containing specific products
- Added intelligent search detection that recognizes SKU/barcode patterns and searches BigCommerce for product matches
- Enhanced partial orders search to support both text-based search and product-based search with automatic detection
- Enabled manual quantity reset functionality in order fulfillment pages to fix accidental overscanning
- Updated manual quantity logic to allow negative values that override scanned quantities for error correction
- Enhanced both desktop and mobile interfaces to support quantity reduction through manual adjustments
- Created comprehensive "Partial SKU Summary" feature analyzing outstanding items across all partial orders in selected date range
- Added SKU aggregation functionality showing consolidated quantities needed, grouped by SKU with bin picking number display
- Implemented sortable table (SKU, Product Name, Quantity, Bin Picking Number) with print functionality for warehouse pick lists
- Enhanced partial orders page with "Partial SKU Summary" button linking to new consolidated reporting feature
- Created custom Superman logo with animated flying cape for header branding
- Redesigned order search page layout with 80% width for search functionality and 20% for recent orders sidebar
- Converted Recent Orders to collapsible accordion dropdown (closed by default) for improved UI focus
- Enhanced header navigation with HOME icon button and clear navigation links to main app pages
- Removed Home button from order search section to reduce UI clutter and improve user flow
- Updated partial orders page with default sort by BigCommerce Created date (oldest first) for better chronological ordering
- Added BigCommerce Status column to partial orders table showing order status from BigCommerce API
- Enhanced both desktop table and mobile card views to display BigCommerce status information
- Updated sorting functionality to include BigCommerce Status sorting options in both desktop and mobile interfaces
- Fixed BigCommerce API integration: corrected endpoint from v3 to v2 for proper order status retrieval
- Successfully implemented real-time BigCommerce status display showing actual order statuses (Shipped, Awaiting Shipment, etc.)
- Added manual order management buttons to order fulfillment pages with "Mark Complete" and "Delete Order" functionality
- Implemented comprehensive API endpoints for manual order operations with proper validation and error handling
- Fixed React Query cache invalidation issues to ensure order status updates display immediately after manual operations
- Fixed critical partial orders filtering bug: updated logic to check most recent log status per order instead of any partial log
- Enhanced partial orders page to properly exclude completed orders from the list when marked as complete
- Added comprehensive note and action management to partial orders page with note viewing/editing modals and dropdown action menus
- Enhanced both desktop table and mobile card layouts with note icons (blue when notes exist, gray outline when empty) and 3-dot action menus
- Implemented API endpoint for updating order notes with proper cache invalidation and toast notifications
- Added note viewing modal, note editing modal with character count, and dropdown actions for Mark Complete/Delete Order/Edit Note
- Replaced FontAwesome icons with Lucide React icons for better visibility and reliability (StickyNote, MoreVertical, Check, Edit, Trash2)
- Enhanced note view modal to allow direct editing with textarea, character count, and Save/Cancel buttons
- Added Partial Orders navigation card to dashboard (both mobile and desktop) with yellow Clock icon
- Integrated Partial Orders into top header navigation menu and mobile hamburger menu for easier access
- Created "View Orders" button for each SKU line in Partial SKU Summary showing all partial orders containing that SKU
- Implemented accordion-style modal displaying orders with detailed item breakdowns when clicked
- Added comprehensive order details including customer name, completion status, and individual SKU progress tracking
- Enhanced both mobile and desktop interfaces with Eye icon buttons for viewing orders by SKU
- Highlighted selected SKU in blue with "Selected" badge for easy identification in order details
- Optimized print summary format with reduced text sizes (12px body, 11px table), minimized spacing, and 2-column layout for generation info
- Created warehouse-friendly compact print layout using CSS Grid for better space utilization
- Added comprehensive search functionality to Partial SKU Summary page filtering by SKU, product name, or bin picking number with substring matching
- Implemented search field in both mobile and desktop views with search icon and filtered results indicators
- Added sorting by order count alongside existing column sorting options (SKU, Product Name, Quantity, Bin Picking Number)
- Enhanced table headers with clickable sorting for all columns including the new "Orders" column with sort icons
- Implemented ability to edit completed orders: removed disabled state for completed/shipped orders while maintaining read-only for cancelled/refunded orders
- Modified quantity modal behavior: eliminated automatic modal pop-up for multi-quantity items, made scanned quantities clickable to manually set final quantities
- Updated quantity selection modal to set final quantities instead of adding to existing quantities, providing more precise control over fulfillment
- Disabled negative manual quantities: enforced minimum value of 0 for all manual quantity inputs with proper validation and UI feedback
- Fixed duplicate barcode scanning issue: resolved problem where items were being scanned with quantity 2 instead of 1 by implementing scan processing protection
- Added automatic barcode input clearing: manual barcode input field now automatically clears after every scan (successful or failed) with auto-focus for continuous scanning workflow
- Enhanced overscan detection: products with scanned quantities exceeding expected amounts now show red "Error" status badges and prevent order completion
- Migrated from FontAwesome to Lucide React icons throughout product table component for consistency and better performance
- Fixed partial-orders page routing issue: added missing useAuth import to resolve 404 errors on deployed site
- Updated header navigation icons: migrated from FontAwesome to Lucide React icons for consistency and reliability
- Verified all page routes and authentication: confirmed all 21 pages are properly accessible and configured
- **Implemented BigCommerce AI Assistant in Admin Tools page (July 28, 2025)**: Created comprehensive AI-powered query system for analyzing BigCommerce orders, customer data, and fulfillment status
- Added OpenAI API integration with intelligent order detection and context-aware responses using GPT-4o model
- Built conversational interface with example queries, real-time responses, and order data display within Admin Tools section
- Enhanced admin tools with smooth scrolling navigation and integrated BigCommerce AI functionality alongside existing tools
- **Enhanced BigCommerce AI with live API integration (July 28, 2025)**: AI assistant now fetches current order data directly from BigCommerce API for real-time status information
- Added comprehensive order detail extraction including payment status, shipping info, modification dates, and item counts
- Enhanced AI responses to provide detailed BigCommerce order status instead of only local warehouse data
- Implemented fallback system: checks local storage first, then queries BigCommerce API for fresh data when needed
- **Enhanced BigCommerce AI for older order queries (July 28, 2025)**: Added broader search capabilities to find older orders beyond local database
- Implemented 90-day date-based BigCommerce API search with pagination to locate historical orders
- Enhanced fallback strategy with multiple search approaches for comprehensive order coverage
- Added intelligent context switching between specific order queries (90 days) and general information requests (30 days)
- **Enhanced BigCommerce AI for conversational interface (July 28, 2025)**: Updated AI to answer questions naturally without always searching for orders
- Enabled AI to handle broader range of BigCommerce functions including store settings, policies, shipping rates, and general guidance
- Updated example queries to include general BigCommerce help questions alongside order-specific queries
- Created dedicated BigCommerce AI page (/bigcommerce-ai) with conversation export functionality and improved user interface
- **Implemented 90-day order coverage with pagination (July 28, 2025)**: Enhanced BigCommerce AI to query up to 90 days of orders using date filters
- Added pagination support to fetch all orders within date range (up to 25,000 orders with safety limits)
- Optimized search strategy: 90-day coverage for specific order queries, 30-day for general queries
- **Enhanced pagination limits for high-volume stores (July 28, 2025)**: Increased pagination from 5,000 to 25,000 orders to handle stores with 15,000+ orders in 90 days
- Added comprehensive progress logging and order accumulation tracking during large data fetches
- Enhanced search coverage reporting to show actual order counts from both local database and BigCommerce API
- **Fixed BigCommerce API authentication issues (July 28, 2025)**: Resolved environment variable mapping from BC_* to BIGCOMMERCE_* for proper API access
- Corrected all BigCommerce AI endpoints to use BIGCOMMERCE_STORE_HASH and BIGCOMMERCE_ACCESS_TOKEN instead of BC_STORE_HASH and BC_ACCESS_TOKEN
- **Fixed BigCommerce API JSON response format (July 28, 2025)**: Added 'Accept: application/json' header to all BigCommerce v2 API calls
- Resolved XML vs JSON parsing errors - BigCommerce v2 API returns XML by default, now properly requests JSON format
- Enhanced error handling with detailed response logging for API debugging
- **Enhanced BigCommerce AI order status reporting (July 28, 2025)**: Fixed AI prompt context to properly display live BigCommerce order status information
- Updated order context structure to include comprehensive BigCommerce status data (status, payment, dates, totals, shipping)
- Added specific AI instructions to extract and display order status fields for multi-order queries
- Fixed order history page authentication error: added missing useAuth import to resolve authentication issues
- Enhanced order history search functionality: changed from real-time search to manual search with Enter key or Submit button
- Added proper delete order functionality: implemented complete order deletion with confirmation dialogs and proper API integration
- Added "Edit Completed" button to order history detail page: allows editing of completed orders with confirmation dialog and redirect to fulfillment page
- Enhanced order management button logic: "Mark Complete" button only shows for non-completed orders, "Edit Completed" only for completed orders
- Expanded edit functionality to include partial orders: "Edit Partial" button now shows for partial orders, "Edit Completed" for fulfilled orders
- Updated button display logic: Edit button shows for both fulfilled and partial orders, Mark Complete only shows for incomplete orders
- CRITICAL FIX: Fixed auto-completion logic that was incorrectly allowing orders to complete when overscanned or incomplete
- Updated completion validation: now requires EXACT quantities (=== not >=) and prevents completion when items are overscanned or missing
- Enhanced auto-completion checks: added validation for incomplete items with zero quantities and comprehensive debug logging
- Fixed user attribution in fulfillment records: now uses actual authenticated user names instead of hardcoded "Warehouse User"
- Fixed roster timezone issues for Brisbane (+10): implemented proper timezone handling using date-fns-tz library
- Updated server-side roster API to calculate week dates in Brisbane timezone preventing shift misalignment
- Enhanced client-side roster page to process all Tanda timestamps in Brisbane timezone for accurate shift display
- Fixed Sunday shift visibility issues by ensuring all date calculations use Australia/Brisbane timezone
- Added comprehensive "Shift Starts at" time filter to roster page with inline layout and proper alignment
- Made roster filters more compact: changed app name from "SUPERTeam" to "OSCAR" and optimized filter sizing
- Fixed time filter positioning and height alignment with department and staff filters
- Enhanced dashboard with real-time analytics including live order fulfillment metrics (orders/hour, accuracy rates)
- Added performance trend charts with weekly/monthly data visualization using Recharts library
- Implemented auto-refresh functionality for live dashboard updates every 30 seconds
- Created new API endpoints for hourly analytics and daily trend data analysis
- Fixed critical timezone consistency issue: all analytics now use Brisbane timezone (+10) for accurate business hour tracking
- Enhanced timezone handling with date-fns-tz library to properly convert between BigCommerce UTC and Brisbane local time
- Implemented proper timezone conversion for all performance metrics, trends, and real-time analytics data
- **Implemented comprehensive Playful Error Mascot system (/error-demo) with multiple personalities guiding users through troubleshooting**
- Created ErrorMascot component with three distinct personalities: Cheerful Ollie, Technical Terry, and Helpful Harry
- Added context-aware troubleshooting tips for network, authentication, API, timeout, and generic errors with interactive guidance
- Implemented global error handler with modal overlay for critical errors and toast notifications for minor issues
- Enhanced error boundary to use friendly mascot interface instead of generic error messages
- Added comprehensive error demo page showcasing all error types and mascot personalities with live interaction
- Integrated error handling throughout navigation (both desktop header and mobile menu) for easy access to error testing
- **Implemented comprehensive Micro-Interactions for User Engagement system (January 18, 2025)**: Created extensive micro-interaction library with animated components for enhanced user experience
- **Fixed B2B company saved addresses functionality (January 18, 2025)**: Enhanced address API to extract company primary addresses and try multiple endpoint formats
- **Fixed B2B Edition API authentication (January 18, 2025)**: Corrected all B2B API endpoints to use 'authToken' header instead of 'Authorization: Bearer' format
- **Enhanced B2B quotes with Australian requirements (January 18, 2025)**: Added Australian state dropdown, default country to Australia, and improved saved address selection workflow
- Built micro-interactions.tsx with 10+ interactive components: RippleButton, FloatingActionButton, AnimatedCounter, LoadingDots, PulseEffect, SlideIn, HoverLift, AnimatedProgressBar, ShakeAnimation
- Enhanced UI components (Button, Card) with hover effects, scaling animations, and improved transitions for responsive feedback
- Added custom CSS animations: shimmer, float, glow, wiggle, heartbeat effects with interactive card and button enhancement styles
- Integrated micro-interactions throughout home page with staggered SlideIn animations, HoverLift effects, and animated icons
- Enhanced scanner input with PulseEffect and HoverLift animations for better user feedback during scanning operations
- Upgraded order search interface with LoadingDots animations, enhanced input focus effects, and smooth transitions
- Created product table with real-time progress bars, animated status badges, and interactive quantity controls with scale effects
- Added floating action buttons to key pages for quick access and improved navigation with tooltip animations
- Built success animation system with SuccessAnimation, FloatingSuccess, and ScanFeedback components for immediate user feedback
- Created enhanced toast notification system with progress bars, animated icons, and improved visual hierarchy
- Applied comprehensive micro-interactions to order fulfillment workflow with real-time visual feedback for scanning and completion states
- Added comprehensive time filters for live analytics: 30min, 1h, 2h, 4h, 6h, 8h, 10h, 12h, 24h, 48h with adaptive intervals
- Fixed 12-hour filter functionality with smart interval sizing (15min for ≤2h, 30min for ≤8h, 60min for >8h)
- Made "Today" the default for performance trends instead of 30-day view for better user experience
- Enhanced BigCommerce API integration to fetch ALL orders in timeframe using pagination (removed 250-order limit)
- Fixed all analytics calculation errors and timezone consistency issues for accurate Brisbane business metrics
- Added comprehensive page filter options: 2 days, 3 days, year-to-date (YTD), and 12 months across all dashboard sections
- Changed performance trends default back to 7 days as requested by user
- Implemented proper year-to-date calculation using Brisbane timezone for accurate business metrics
- **Redesigned landing page with OSCAR superhero branding (January 18, 2025)**: Created comprehensive splash page introducing OSCAR acronym with Superman-style hero character featuring "O" emblem
- Added animated SVG superhero with cape, gradient backgrounds, and interactive feature cards explaining each OSCAR component
- Enhanced landing page with modern design including gradients, hover effects, and "Enter OSCAR Command Center" call-to-action
- Updated application branding from "Order Fulfillment Scanner" to "OSCAR - Order Fulfillment Management System" throughout documentation
- Created comprehensive BigCommerce Performance dashboard (/bigcommerce-performance) with revenue analytics and marketing insights
- Added database tables for analytics snapshots, Google Analytics data, and Google Ads data to support performance tracking
- Implemented real-time BigCommerce metrics with revenue trends, order analysis, customer insights, and product performance
- Added placeholder integrations for Google Analytics and Google Ads data with sample metrics for conversion tracking
- Enhanced performance dashboard with auto-refresh capability, multiple time range filters, and comprehensive data visualizations
- Integrated BigCommerce Performance into navigation menu (both desktop header and mobile menu) for easy access
- Added order status filtering to BigCommerce Performance dashboard: now excludes Incomplete, Refunded, Cancelled, and Manual Verification Required orders by default
- Increased BigCommerce order fetch limit to 6,000 orders (24 pages) to capture all orders in 30-day period
- Updated date formatting to Australian convention (dd/mm/yyyy) throughout BigCommerce Performance dashboard charts and displays
- Added channel filtering with revenue breakdown by Storefront, API/External, and Manual order sources
- Fixed revenue calculation to show accurate total of $658,581.66 AUD for 5,304 orders with proper status filtering
- Implemented dropdown order status filter allowing selection of specific statuses: Exclude Default, All Statuses, Awaiting Fulfillment, Awaiting Shipment, Partially Shipped, Shipped, Completed, Awaiting Pickup, Incomplete, Refunded, Cancelled, Manual Verification
- Created comprehensive B2B Quotes management system (/b2b-quotes) with email parsing, AI extraction, and rule-based processing capabilities
- Added database tables for B2B quotes (b2b_quotes, b2b_quote_items, b2b_quote_rules) to store quote data, items, and processing rules
- Implemented API endpoints for complete CRUD operations on quotes, quote items, and processing rules with proper authentication
- Created frontend interface for B2B quotes with email input, rule builder, and quote management sections
- Integrated OpenAI API endpoint for extracting structured data from email content (customer info, items, addresses)
- Added B2B Quotes navigation to home page dashboard (desktop and mobile) and header navigation menus
- Enhanced storage layer with comprehensive B2B quotes methods for database operations
- Backend status filtering logic properly handles all status options with appropriate order filtering based on selection
- Created dedicated Quote Processing Rules page (/b2b-quote-rules) for persistent rule management with full CRUD operations
- Enhanced B2B quotes page with comprehensive BigCommerce B2B fields including shipping and billing addresses
- Added manual quote creation mode allowing users to create quotes without email parsing
- Integrated BigCommerce shipping API for live shipping rate quotes based on address and product information
- Added "Copy from Billing" functionality for quick shipping address population
- Implemented additional B2B fields: buyer phone, reference number, special instructions, preferred delivery date
- Added navigation link from B2B quotes page to Quote Processing Rules management page
- Updated API endpoints from /api/b2b/* to /api/b2b-quote-rules for consistency
- **Major architectural change (January 17, 2025)**: Replaced custom B2B database storage with BigCommerce B2B API integration (https://api-b2b.bigcommerce.com/api/v3/io/)
- Migrated all B2B quotes operations to use BigCommerce B2B API while preserving existing UI components
- Updated all B2B endpoints in server/routes.ts to make HTTP requests to BigCommerce B2B API instead of local database
- Preserved existing frontend UI and user experience while replacing backend with official BigCommerce B2B integration
- Quote Processing Rules remain stored locally for custom business logic
- Fixed B2B API authentication: discovered B2B Edition API uses 'authToken' header (not 'Authorization: Bearer' format)
- Updated B2B endpoints to use correct paths: /companies (plural) and /rfq (Request for Quote, not /quotes)
- Successfully integrated with BigCommerce B2B Edition - confirmed 548 companies loading from live API
- Fixed B2B Edition API authentication headers: changed all endpoints from 'Authorization: Bearer' to 'authToken' header format
- Enhanced B2B quotes interface with Australian state dropdown for automatic state selection
- Set default country to "Australia" for all billing and shipping addresses
- Updated address handling to load saved addresses to dropdown first, then populate fields only after selection
- Fixed B2B addresses API: migrated from broken v2 endpoint to working v3 endpoint (/api/v3/io/addresses)
- Added comprehensive name and company fields to billing address section (First Name, Last Name, Company) matching shipping section
- Changed "Default" label background to light blue (bg-blue-100) in saved address dropdowns for better visibility
- Implemented B2B Address Form Autocomplete Suggestions with Australian city/suburb database and Google Places API fallback
- Enhanced autocomplete with saved B2B addresses integration, automatic field population (city, state, postcode) when selecting suggestions
- Removed all placeholder text from B2B quote forms to eliminate confusion with real data
- Fixed automatic loading of default billing and shipping addresses when a company is selected by using isDefault flag from addresses
- Fixed address autocomplete dropdown positioning to prevent input field movement when suggestions appear
- Implemented combined search and select dropdown for company selection using Command component with integrated filtering
- Moved Company field to top position above Contact Name and Email in customer information section
- Fixed dropdown positioning to appear below input with proper width matching and added comprehensive error handling to prevent runtime errors
- Added separate saved address dropdowns for billing and shipping addresses with proper filtering
- **Implemented AP Manifest Correction Fee processing (January 21, 2025)**: Added CSV upload functionality to process Australia Post weight discrepancy reports
- Created comprehensive AP manifest endpoints to cross-reference consignment IDs with BigCommerce order shipments API
- Built accordion-style display interface showing weight discrepancies with declared vs actual measurements
- Added checkbox tracking system with database persistence to mark reviewed orders
- Enhanced order display with product details showing individual product weights for reconciliation
- **Fixed B2B product search with comprehensive improvements (January 18, 2025)**: Implemented hybrid search approach using BigCommerce API + B2B pricing overlay
- Enhanced B2B product search to use proven BigCommerce API search logic (GTIN→UPC→SKU→keyword) then apply B2B pricing when available
- Fixed product variation display with comprehensive variant option extraction from BigCommerce variants API
- Added search result prioritization: exact SKU matches first, then partial SKU matches, then alphabetical sorting
- Enhanced variation display with error handling and proper option formatting showing "Option Name: Value" in blue text
- Resolved JavaScript errors in ProductSearchDialog component with safe null checking and error boundaries
- **Fixed BigCommerce B2B quotes and shipping integration (January 18, 2025)**: Corrected quote creation API format and implemented proper shipping endpoints
- Updated quote creation to use correct BigCommerce B2B API format with grandTotal, discount, subtotal, userEmail, contactInfo, and productList structure
- Implemented BigCommerce B2B shipping methods API integration with fallback to standard shipping options
- Fixed quote data transformation to match official BigCommerce B2B Edition API documentation requirements
- Enhanced error handling and debugging for B2B quote creation with comprehensive request/response logging
- **Implemented comprehensive shipping integration using Consignments API (January 18, 2025)**: Rebuilt shipping system to use BigCommerce Consignments API for accurate real-time rates
- Created ShippingConsignmentsService class implementing the full consignments workflow (cart → checkout → consignment → shipping options)
- Added support for ShipperHQ calculated rates based on product weight/dimensions and shipping address
- Maintained B2B custom shipping methods integration with multiple endpoint fallbacks
- Enhanced frontend to display shipping method types with visual indicators (📦 Calculated, 🏢 B2B Custom, 🚚 BigCommerce, 📦 Static)
- Created comprehensive shipping integration documentation at docs/shipping-integration-plan.md
- **Fixed order access for cancelled/refunded orders (July 29, 2025)**: Updated server-side logic to allow viewing cancelled and refunded orders (e.g., order 468656) while preventing fulfillment operations
- Enhanced order response structure to include canView, isBlocked, and orderStatus properties for proper frontend handling
- Removed complete access blocking for cancelled/refunded orders - now returns order data with appropriate status flags
- **Implemented comprehensive refund system (July 29, 2025)**: Added individual item refund functionality with red pill status badges and 3-dot dropdown menus
- Created "Mark Order as Refunded" capability for complete order refund processing with orange button styling
- Added refund API endpoints for both individual items (/api/orders/:orderId/items/:sku/refund) and full orders (/api/orders/:orderId/refund)
- Enhanced ProductTable component with dropdown actions menu supporting both desktop table and mobile card views
- Integrated refund state management throughout order fulfillment workflow with proper error handling and toast notifications
- **Enhanced partial order navigation (July 29, 2025)**: Updated redirect behavior so partial orders return to /partial-orders page instead of /search when completed or refunded
- Modified completion modal, fulfillment mutations, and all order management actions to properly redirect partial orders back to the partial orders dashboard  
- Enhanced user workflow continuity by ensuring partial order users stay within the partial orders management interface
- **Fixed BigCommerce API rate limiting and JavaScript errors (July 29, 2025)**: Resolved "Too many simultaneous requests" errors by implementing sequential API processing with delays
- Replaced simultaneous Promise.all requests with sequential processing and 200ms delays between requests to prevent rate limit violations
- Fixed ProductTable JavaScript error "bigcommerceProducts.find is not a function" by adding proper array validation in getLineCost function
- Restored BigCommerce status display functionality while maintaining rate limiting protection

## Changelog
- June 30, 2025: Initial setup
- June 30, 2025: Added camera scanning, product lookup, and manual quantity entry features
- January 02, 2025: Implemented password-based authentication with Google OAuth integration
- July 07, 2025: Fixed Google OAuth error 400 by resolving route conflicts and updating redirect URI configuration
- January 17, 2025: Replaced custom B2B quotes database storage with BigCommerce B2B API integration (https://api-b2b.bigcommerce.com/api/v3/io/)
- January 18, 2025: Implemented comprehensive micro-interactions system for enhanced user engagement throughout the OSCAR application