import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useAuth } from "@/hooks/useAuth";
import { useIsMobile } from "@/hooks/use-mobile";
import { useLocation } from "wouter";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import Landing from "@/pages/landing";
import Login from "@/pages/login";
import Home from "@/pages/home";
import Dashboard from "@/pages/dashboard";
import Profile from "@/pages/profile";
import OrderSearch from "@/pages/order-search";
import OrderFulfillment from "@/pages/order-fulfillment";
import OrderHistory from "@/pages/order-history";
import OrderDetail from "@/pages/order-detail";
import BigCommerceOrders from "@/pages/bigcommerce-orders";
import ProductLookup from "@/pages/product-lookup";
import PickList from "@/pages/pick-list";
import PickListDetail from "@/pages/pick-list-detail";
import PartialOrders from "@/pages/partial-orders";
import PartialSkuSummary from "@/pages/partial-sku-summary";
import BigCommercePerformance from "@/pages/bigcommerce-performance";

import Roster from "@/pages/roster";
import NotFound from "@/pages/not-found";
import ApiTest from "@/pages/api-test";
import AdminUsers from "@/pages/admin-users";
import AdminRoles from "@/pages/admin-roles";
import ResetPassword from "@/pages/reset-password";
import B2BQuotes from "@/pages/b2b-quotes";
import B2BQuoteRules from "@/pages/b2b-quote-rules";
import ErrorDemo from "@/pages/error-demo";
import AdminTools from "@/pages/admin-tools";
import BigCommerceAI from "@/pages/bigcommerce-ai";
import APManifestCorrection from "@/pages/ap-manifest-correction";
import Geat2GoReconciliation from "@/pages/geat2go-reconciliation";
import GscRedirects from "@/pages/gsc-redirects";
import SyncMonitor from "@/pages/sync-monitor";
import SyncLogs from "@/pages/sync-logs";
import OrderStatus from "@/pages/order-status";
import Invoices from "@/pages/invoices";
import B2BAutoSettings from "@/pages/b2b-auto-settings";
import FastMovers from "@/pages/fast-movers";
import { BackupAdminPage } from "@/pages/backup-admin";
import FredIntegration from "@/pages/fred-integration";
import B2BAdmin from "@/pages/b2b-admin";
import FredReconciliation from "@/pages/fred-reconciliation";
import CloudTalkSettings from "@/pages/cloudtalk-settings";
import CloudTalkDialpad from "@/pages/cloudtalk-dialpad";
import ClickCollectManagement from "@/pages/click-collect-management";
import ClickCollectKiosk from "@/pages/click-collect-kiosk";
import ClickCollectSettings from "@/pages/click-collect-settings";
import StatusUpdateRules from "@/pages/status-update-rules";
import QuickOrderStatus from "@/pages/quick-order-status";
import PackingSlip from "@/pages/packing-slip";
import PWAInstallPrompt from "@/components/pwa-install-prompt";
import OfflineIndicator from "@/components/offline-indicator";
import AppUpdatePrompt from "@/components/app-update-prompt";
import { ServiceWorkerUpdater } from "@/components/ServiceWorkerUpdater";
import { UpdatePrompt } from "@/components/UpdatePrompt";
import { VersionIndicator } from "@/components/VersionIndicator";
import { ErrorBoundary } from "@/components/error-boundary";
import { GlobalErrorHandler } from "@/components/global-error-handler";
import { HeaderNavigation } from "@/components/header-navigation";
import { usePWA } from "@/hooks/usePWA";

function Router() {
  const { isAuthenticated, isLoading } = useAuth();

  return (
    <Switch>
      {/* Public routes available without authentication */}
      <Route path="/reset-password" component={ResetPassword} />
      <Route path="/login" component={Login} />
      <Route path="/login-simple" component={Login} />
      
      {/* Show landing page for root if not authenticated */}
      <Route path="/">
        {isAuthenticated ? <Home /> : <Landing />}
      </Route>
      
      {/* All protected routes */}
      <Route path="/dashboard">
        <ProtectedRoute><Dashboard /></ProtectedRoute>
      </Route>
      <Route path="/profile">
        <ProtectedRoute><Profile /></ProtectedRoute>
      </Route>
      <Route path="/search">
        <ProtectedRoute><OrderSearch /></ProtectedRoute>
      </Route>
      <Route path="/order/:orderId">
        <ProtectedRoute><OrderFulfillment /></ProtectedRoute>
      </Route>
      <Route path="/packing-slip/:orderId">
        <ProtectedRoute><PackingSlip /></ProtectedRoute>
      </Route>
      <Route path="/history">
        <ProtectedRoute><OrderHistory /></ProtectedRoute>
      </Route>
      <Route path="/history/:orderId">
        <ProtectedRoute><OrderDetail /></ProtectedRoute>
      </Route>
      <Route path="/bigcommerce-orders">
        <ProtectedRoute><BigCommerceOrders /></ProtectedRoute>
      </Route>
      <Route path="/lookup">
        <ProtectedRoute><ProductLookup /></ProtectedRoute>
      </Route>
      <Route path="/pick-lists">
        <ProtectedRoute><PickList /></ProtectedRoute>
      </Route>
      <Route path="/pick-list/:id">
        <ProtectedRoute><PickListDetail /></ProtectedRoute>
      </Route>
      <Route path="/partial-orders">
        <ProtectedRoute><PartialOrders /></ProtectedRoute>
      </Route>
      <Route path="/partial-sku-summary">
        <ProtectedRoute><PartialSkuSummary /></ProtectedRoute>
      </Route>
      <Route path="/roster">
        <ProtectedRoute><Roster /></ProtectedRoute>
      </Route>
      <Route path="/bigcommerce-performance">
        <ProtectedRoute><BigCommercePerformance /></ProtectedRoute>
      </Route>

      <Route path="/admin/users">
        <ProtectedRoute><AdminUsers /></ProtectedRoute>
      </Route>
      <Route path="/admin-users">
        <ProtectedRoute><AdminUsers /></ProtectedRoute>
      </Route>
      <Route path="/admin/roles">
        <ProtectedRoute><AdminRoles /></ProtectedRoute>
      </Route>
      <Route path="/api-test">
        <ProtectedRoute><ApiTest /></ProtectedRoute>
      </Route>
      <Route path="/b2b-quotes">
        <ProtectedRoute><B2BQuotes /></ProtectedRoute>
      </Route>
      <Route path="/b2b-admin">
        <ProtectedRoute><B2BAdmin /></ProtectedRoute>
      </Route>
      <Route path="/b2b-quote-rules">
        <ProtectedRoute><B2BQuoteRules /></ProtectedRoute>
      </Route>
      <Route path="/error-demo">
        <ProtectedRoute><ErrorDemo /></ProtectedRoute>
      </Route>
      <Route path="/admin-tools">
        <ProtectedRoute><AdminTools /></ProtectedRoute>
      </Route>
      <Route path="/bigcommerce-ai">
        <ProtectedRoute><BigCommerceAI /></ProtectedRoute>
      </Route>
      <Route path="/admin/ap-manifest-correction">
        <ProtectedRoute><APManifestCorrection /></ProtectedRoute>
      </Route>
      <Route path="/ap-manifest-correction">
        <ProtectedRoute><APManifestCorrection /></ProtectedRoute>
      </Route>
      <Route path="/admin/geat2go-reconciliation">
        <ProtectedRoute><Geat2GoReconciliation /></ProtectedRoute>
      </Route>
      <Route path="/geat2go-reconciliation">
        <ProtectedRoute><Geat2GoReconciliation /></ProtectedRoute>
      </Route>
      <Route path="/admin/gsc-redirects">
        <ProtectedRoute><GscRedirects /></ProtectedRoute>
      </Route>
      <Route path="/admin/sync-monitor">
        <ProtectedRoute><SyncMonitor /></ProtectedRoute>
      </Route>
      <Route path="/sync-logs">
        <ProtectedRoute><SyncLogs /></ProtectedRoute>
      </Route>
      <Route path="/admin/order-status">
        <ProtectedRoute><OrderStatus /></ProtectedRoute>
      </Route>
      <Route path="/admin/b2b-auto-settings">
        <ProtectedRoute><B2BAutoSettings /></ProtectedRoute>
      </Route>
      <Route path="/admin/fast-movers">
        <ProtectedRoute><FastMovers /></ProtectedRoute>
      </Route>
      <Route path="/invoices">
        <ProtectedRoute><Invoices /></ProtectedRoute>
      </Route>
      <Route path="/admin/backup">
        <ProtectedRoute><BackupAdminPage /></ProtectedRoute>
      </Route>
      <Route path="/admin/fred-integration">
        <ProtectedRoute><FredIntegration /></ProtectedRoute>
      </Route>
      <Route path="/admin/fred-reconciliation">
        <ProtectedRoute><FredReconciliation /></ProtectedRoute>
      </Route>
      <Route path="/admin/cloudtalk-settings">
        <ProtectedRoute><CloudTalkSettings /></ProtectedRoute>
      </Route>
      <Route path="/admin/cloudtalk-dialpad">
        <ProtectedRoute><CloudTalkDialpad /></ProtectedRoute>
      </Route>
      <Route path="/click-collect-kiosk">
        <ProtectedRoute allowKioskOnly={true}><ClickCollectKiosk /></ProtectedRoute>
      </Route>
      <Route path="/click-collect-settings">
        <ProtectedRoute><ClickCollectSettings /></ProtectedRoute>
      </Route>
      <Route path="/admin/status-update-rules">
        <ProtectedRoute><StatusUpdateRules /></ProtectedRoute>
      </Route>
      <Route path="/quick-order-status">
        <ProtectedRoute><QuickOrderStatus /></ProtectedRoute>
      </Route>
      <Route path="/click-collect">
        <ProtectedRoute><ClickCollectManagement /></ProtectedRoute>
      </Route>
      
      {/* Fallback to 404 */}
      <Route component={NotFound} />
    </Switch>
  );
}

function AppContent() {
  const [location] = useLocation();
  const { skipWaiting } = usePWA();
  
  return (
    <div className="min-h-screen bg-gray-50">
      <HeaderNavigation />
      <main className="container mx-auto px-4 py-6">
        <ErrorBoundary resetKeys={[location]}>
          <Router />
        </ErrorBoundary>
      </main>
      <PWAInstallPrompt />
      <OfflineIndicator />
      <UpdatePrompt onUpdate={skipWaiting} />
      <VersionIndicator />
      <GlobalErrorHandler />
    </div>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <AppContent />
          <Toaster />
        </TooltipProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default App;
