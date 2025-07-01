import { Link } from "wouter";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";

export default function Home() {
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="flex justify-between items-center mb-8">
          <div>
            <Link href="/" className="text-3xl font-bold text-secondary mb-2 cursor-pointer hover:text-primary transition-colors block">
              <i className="fas fa-warehouse text-primary mr-3"></i>
              Order Fulfillment Scanner
            </Link>
            <p className="text-secondary/70">
              Welcome back, {user?.firstName || user?.email || 'User'}
            </p>
          </div>
          <Button
            onClick={() => window.location.href = "/api/logout"}
            variant="outline"
            className="text-secondary border-secondary/20 hover:bg-secondary/5"
          >
            <i className="fas fa-sign-out-alt mr-2"></i>
            Sign Out
          </Button>
        </div>

        {/* Main Actions */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
          <Link href="/search">
            <Card className="cursor-pointer hover:shadow-lg transition-shadow">
              <CardContent className="p-6 text-center">
                <i className="fas fa-search text-4xl text-primary mb-4"></i>
                <h3 className="text-xl font-semibold text-secondary mb-2">
                  Search Orders
                </h3>
                <p className="text-secondary/70 text-sm">
                  Find and start fulfilling orders by scanning or entering order numbers
                </p>
              </CardContent>
            </Card>
          </Link>

          <Link href="/lookup">
            <Card className="cursor-pointer hover:shadow-lg transition-shadow">
              <CardContent className="p-6 text-center">
                <i className="fas fa-barcode text-4xl text-primary mb-4"></i>
                <h3 className="text-xl font-semibold text-secondary mb-2">
                  Product Lookup
                </h3>
                <p className="text-secondary/70 text-sm">
                  Scan products to view details, prices, and bin locations
                </p>
              </CardContent>
            </Card>
          </Link>

          <Link href="/history">
            <Card className="cursor-pointer hover:shadow-lg transition-shadow">
              <CardContent className="p-6 text-center">
                <i className="fas fa-history text-4xl text-primary mb-4"></i>
                <h3 className="text-xl font-semibold text-secondary mb-2">
                  Order History
                </h3>
                <p className="text-secondary/70 text-sm">
                  View completed orders and fulfillment history
                </p>
              </CardContent>
            </Card>
          </Link>
        </div>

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