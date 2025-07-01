import { Link } from "wouter";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { useIsMobile } from "@/hooks/use-mobile";
import { Search, Package, History, LogOut, Smartphone } from "lucide-react";

export default function Home() {
  const { user } = useAuth();
  const isMobile = useIsMobile();

  return (
    <div className={`min-h-screen bg-background ${isMobile ? 'mobile-safe-area mobile-container' : 'p-6'}`}>
      <div className={isMobile ? 'w-full' : 'max-w-4xl mx-auto'}>
        {/* Header */}
        <div className={`${isMobile ? 'space-y-4 mb-6' : 'flex justify-between items-center mb-8'}`}>
          <div className={isMobile ? 'text-center' : ''}>
            <h1 className={`font-bold text-secondary mb-2 ${isMobile ? 'text-xl' : 'text-3xl'}`}>
              <i className="fas fa-warehouse text-primary mr-2"></i>
              {isMobile ? 'Dashboard' : 'Warehouse Dashboard'}
            </h1>
            <p className={`text-secondary/70 ${isMobile ? 'text-sm' : ''}`}>
              Welcome back, {user?.firstName || user?.email || 'User'}
            </p>
          </div>
          <Button
            onClick={() => window.location.href = "/api/logout"}
            variant="outline"
            className={`text-secondary border-secondary/20 hover:bg-secondary/5 ${isMobile ? 'w-full' : ''}`}
          >
            <LogOut className="h-4 w-4 mr-2" />
            Sign Out
          </Button>
        </div>

        {/* Main Actions */}
        <div className={`grid gap-6 mb-8 ${isMobile ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'}`}>
          <Link href="/search">
            <Card className={`cursor-pointer hover:shadow-lg transition-shadow ${isMobile ? 'touch-target' : ''}`}>
              <CardContent className={`${isMobile ? 'p-8' : 'p-6'} text-center`}>
                <Search className="h-12 w-12 text-primary mb-4 mx-auto" />
                <h3 className={`font-semibold text-secondary mb-2 ${isMobile ? 'text-2xl' : 'text-xl'}`}>
                  Search Orders
                </h3>
                <p className={`text-secondary/70 ${isMobile ? 'text-base' : 'text-sm'}`}>
                  Find and start fulfilling orders by scanning or entering order numbers
                </p>
              </CardContent>
            </Card>
          </Link>

          <Link href="/lookup">
            <Card className={`cursor-pointer hover:shadow-lg transition-shadow ${isMobile ? 'touch-target' : ''}`}>
              <CardContent className={`${isMobile ? 'p-8' : 'p-6'} text-center`}>
                <Package className="h-12 w-12 text-primary mb-4 mx-auto" />
                <h3 className={`font-semibold text-secondary mb-2 ${isMobile ? 'text-2xl' : 'text-xl'}`}>
                  Product Lookup
                </h3>
                <p className={`text-secondary/70 ${isMobile ? 'text-base' : 'text-sm'}`}>
                  Scan products to view details, prices, and bin locations
                </p>
              </CardContent>
            </Card>
          </Link>

          <Link href="/history">
            <Card className={`cursor-pointer hover:shadow-lg transition-shadow ${isMobile ? 'touch-target' : ''}`}>
              <CardContent className={`${isMobile ? 'p-8' : 'p-6'} text-center`}>
                <History className="h-12 w-12 text-primary mb-4 mx-auto" />
                <h3 className={`font-semibold text-secondary mb-2 ${isMobile ? 'text-2xl' : 'text-xl'}`}>
                  Order History
                </h3>
                <p className={`text-secondary/70 ${isMobile ? 'text-base' : 'text-sm'}`}>
                  View completed orders and fulfillment history
                </p>
              </CardContent>
            </Card>
          </Link>
        </div>

        {/* Mobile Native Scanner Badge */}
        {isMobile && (
          <Card className="bg-blue-50 border-blue-200 mb-8">
            <CardContent className="p-6 text-center">
              <Smartphone className="h-8 w-8 text-blue-600 mb-3 mx-auto" />
              <h3 className="text-lg font-semibold text-blue-900 mb-2">
                Mobile App Features
              </h3>
              <p className="text-blue-700 text-sm mb-4">
                Native camera scanning, offline support, and optimized touch interface
              </p>
              <div className="flex items-center justify-center gap-2 text-xs text-blue-600">
                <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                PWA Enabled
              </div>
            </CardContent>
          </Card>
        )}

        {/* Quick Stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-secondary/70 text-sm">Active Orders</p>
                  <p className="text-2xl font-bold text-secondary">-</p>
                </div>
                <i className="fas fa-box text-2xl text-primary"></i>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-secondary/70 text-sm">Today's Fulfilled</p>
                  <p className="text-2xl font-bold text-secondary">-</p>
                </div>
                <i className="fas fa-check-circle text-2xl text-primary"></i>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-secondary/70 text-sm">Scan Accuracy</p>
                  <p className="text-2xl font-bold text-secondary">-</p>
                </div>
                <i className="fas fa-target text-2xl text-primary"></i>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}