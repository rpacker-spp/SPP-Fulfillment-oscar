import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useAuth } from "@/hooks/useAuth";
import { useIsMobile } from "@/hooks/use-mobile";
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
import ResetPassword from "@/pages/reset-password";
import B2BQuotes from "@/pages/b2b-quotes";
import B2BQuoteRules from "@/pages/b2b-quote-rules";
import PWAInstallPrompt from "@/components/pwa-install-prompt";
import SupermanLogo from "@/components/superman-logo";
import { ErrorBoundary } from "@/components/error-boundary";
import { Home as HomeIcon, Search, Package, ClipboardList, History, Clock, ShoppingCart, TrendingUp, FileText } from "lucide-react";

function Router() {
  const { isAuthenticated, isLoading, error } = useAuth();

  // If there's an error or loading, show appropriate fallback
  if (error) {
    console.error('Authentication error:', error);
  }

  return (
    <Switch>
      {/* Public routes available without authentication */}
      <Route path="/reset-password" component={ResetPassword} />
      <Route path="/login" component={Login} />
      <Route path="/login-simple" component={Login} />
      
      {isLoading ? (
        <div className="flex items-center justify-center min-h-64">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
            <p className="text-lg">Loading...</p>
          </div>
        </div>
      ) : !isAuthenticated ? (
        <>
          <Route path="/" component={Landing} />
          <Route path="/login" component={Login} />
          <Route path="/login-simple" component={Login} />
        </>
      ) : (
        <>
          <Route path="/" component={Home} />
          <Route path="/dashboard" component={Dashboard} />
          <Route path="/profile" component={Profile} />
          <Route path="/search" component={OrderSearch} />
          <Route path="/order/:orderId" component={OrderFulfillment} />
          <Route path="/history" component={OrderHistory} />
          <Route path="/history/:orderId" component={OrderDetail} />
          <Route path="/bigcommerce-orders" component={BigCommerceOrders} />
          <Route path="/lookup" component={ProductLookup} />
          <Route path="/pick-lists" component={PickList} />
          <Route path="/pick-list/:id" component={PickListDetail} />
          <Route path="/partial-orders" component={PartialOrders} />
          <Route path="/partial-sku-summary" component={PartialSkuSummary} />
          <Route path="/roster" component={Roster} />
          <Route path="/bigcommerce-performance" component={BigCommercePerformance} />
          <Route path="/admin/users" component={AdminUsers} />
          <Route path="/api-test" component={ApiTest} />
          <Route path="/b2b-quotes" component={B2BQuotes} />
          <Route path="/b2b-quote-rules" component={B2BQuoteRules} />
        </>
      )}
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  const isMobile = useIsMobile();

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <div className="min-h-screen bg-gray-50">
            <header className="bg-primary text-white shadow-lg">
              <div className="container mx-auto px-4 py-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-3">
                    <SupermanLogo className="animate-bounce" />
                    <h1 className="text-xl font-bold">OSCAR</h1>
                  </div>
                  {!isMobile && (
                    <nav className="flex items-center space-x-2">
                      <a href="/" className="px-3 py-2 rounded-lg hover:bg-primary-dark transition-colors duration-200" title="Home">
                        <HomeIcon size={18} className="text-white" />
                      </a>
                      <div className="h-6 w-px bg-white/30 mx-2"></div>
                      <a href="/search" className="px-4 py-2 rounded-lg hover:bg-primary-dark transition-colors duration-200">
                        <Search className="h-4 w-4 mr-2 inline" />Search Orders
                      </a>
                      <a href="/lookup" className="px-4 py-2 rounded-lg hover:bg-primary-dark transition-colors duration-200">
                        <Package className="h-4 w-4 mr-2 inline" />Product Lookup
                      </a>
                      <a href="/pick-lists" className="px-4 py-2 rounded-lg hover:bg-primary-dark transition-colors duration-200">
                        <ClipboardList className="h-4 w-4 mr-2 inline" />Pick Lists
                      </a>
                      <a href="/history" className="px-4 py-2 rounded-lg hover:bg-primary-dark transition-colors duration-200">
                        <History className="h-4 w-4 mr-2 inline" />Order History
                      </a>
                      <a href="/partial-orders" className="px-4 py-2 rounded-lg hover:bg-primary-dark transition-colors duration-200">
                        <Clock className="h-4 w-4 mr-2 inline" />Partial Orders
                      </a>
                      <a href="/bigcommerce-orders" className="px-4 py-2 rounded-lg hover:bg-primary-dark transition-colors duration-200">
                        <ShoppingCart className="h-4 w-4 mr-2 inline" />All Orders
                      </a>
                      <a href="/bigcommerce-performance" className="px-4 py-2 rounded-lg hover:bg-primary-dark transition-colors duration-200">
                        <TrendingUp className="h-4 w-4 mr-2 inline" />Performance
                      </a>
                      <a href="/b2b-quotes" className="px-4 py-2 rounded-lg hover:bg-primary-dark transition-colors duration-200">
                        <FileText className="h-4 w-4 mr-2 inline" />B2B Quotes
                      </a>
                    </nav>
                  )}
                </div>
              </div>
            </header>
            <main className="container mx-auto px-4 py-6">
              <ErrorBoundary>
                <Router />
              </ErrorBoundary>
            </main>
          </div>
          <PWAInstallPrompt />
          <Toaster />
        </TooltipProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default App;
