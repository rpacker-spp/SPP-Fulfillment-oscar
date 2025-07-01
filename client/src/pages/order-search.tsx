import { useState, useEffect, useRef } from "react";
import { useLocation, Link } from "wouter";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { isUnauthorizedError } from "@/lib/authUtils";
import ScannerInput from "@/components/scanner-input";
import QuickMobileScanner from "@/components/quick-mobile-scanner";
import { useIsMobile } from "@/hooks/use-mobile";

export default function OrderSearch() {
  const [orderNumber, setOrderNumber] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const isMobile = useIsMobile();
  const orderInputRef = useRef<HTMLInputElement>(null);

  // Auto-focus the order input when the page loads
  useEffect(() => {
    if (orderInputRef.current) {
      orderInputRef.current.focus();
    }
  }, []);

  // Redirect to login if not authenticated
  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      toast({
        title: "Unauthorized",
        description: "You are logged out. Logging in again...",
        variant: "destructive",
      });
      setTimeout(() => {
        window.location.href = "/api/login";
      }, 500);
      return;
    }
  }, [isAuthenticated, authLoading, toast]);

  const handleSearchOrder = async () => {
    if (!orderNumber.trim()) {
      toast({
        title: "Order Number Required",
        description: "Please enter an order number to search.",
        variant: "destructive"
      });
      return;
    }

    setIsLoading(true);
    try {
      const response = await fetch(`/api/orders/${orderNumber.trim()}`);
      
      if (!response.ok) {
        if (response.status === 404) {
          toast({
            title: "Order Not Found",
            description: `Order ${orderNumber} was not found in BigCommerce.`,
            variant: "destructive"
          });
          return;
        }
        throw new Error(`Failed to fetch order: ${response.status}`);
      }

      const order = await response.json();
      setLocation(`/order/${order.bigcommerceOrderId}`);
    } catch (error) {
      console.error("Error searching order:", error);
      toast({
        title: "Search Failed",
        description: error instanceof Error ? error.message : "Failed to search for order. Please try again.",
        variant: "destructive"
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleScanSuccess = (scannedValue: string) => {
    setOrderNumber(scannedValue);
    // Automatically search when scanned
    setTimeout(() => handleSearchOrder(), 100);
  };

  const handleClearOrder = () => {
    setOrderNumber("");
    if (orderInputRef.current) {
      orderInputRef.current.focus();
    }
  };

  return (
    <div className={`${isMobile ? 'mobile-container mobile-safe-area' : 'max-w-2xl mx-auto p-6'}`}>
      <Card className="bg-surface rounded-xl shadow-lg p-6 mb-6">
        <CardContent className="pt-6">
          <div className={`${isMobile ? 'space-y-3 mb-6' : 'flex justify-between items-center mb-6'}`}>
            <h2 className={`font-bold text-secondary ${isMobile ? 'text-lg text-center' : 'text-2xl'}`}>
              <i className="fas fa-search text-primary mr-2"></i>
              {isMobile ? 'Order Search' : 'Search Order'}
            </h2>
            <Link href="/">
              <Button variant="outline" size="sm" className={`text-secondary border-secondary/20 hover:bg-secondary/5 ${isMobile ? 'w-full' : ''}`}>
                <i className="fas fa-home mr-2"></i>Home
              </Button>
            </Link>
          </div>
          
          {/* Mobile Quick Scanner */}
          {isMobile && (
            <QuickMobileScanner
              onScanSuccess={handleScanSuccess}
              title="Scan Order"
              description="Native camera scanner for order barcodes"
              className="mb-6"
            />
          )}

          <ScannerInput
            onScanSuccess={handleScanSuccess}
            placeholder="Scan order barcode or enter manually below"
            className="mb-6"
            showCameraOption={!isMobile}
            autoSearch={true}
          />

          <div className="space-y-4">
            <div>
              <Label htmlFor="orderNumber" className="block text-sm font-medium text-secondary mb-2">
                Order Number
              </Label>
              <div className="relative">
                <Input
                  ref={orderInputRef}
                  id="orderNumber"
                  type="text"
                  value={orderNumber}
                  onChange={(e) => setOrderNumber(e.target.value)}
                  placeholder="Enter order number"
                  className="text-lg pr-10"
                  onKeyPress={(e) => e.key === 'Enter' && handleSearchOrder()}
                  autoFocus
                />
                {orderNumber && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleClearOrder}
                    className="absolute right-2 top-1/2 transform -translate-y-1/2 h-8 w-8 p-0 hover:bg-gray-100"
                  >
                    <i className="fas fa-times text-gray-400"></i>
                  </Button>
                )}
              </div>
            </div>
            
            <Button
              onClick={handleSearchOrder}
              disabled={isLoading}
              className="w-full bg-primary hover:bg-primary-dark text-white font-semibold py-3 px-6 rounded-lg"
            >
              {isLoading ? (
                <>
                  <i className="fas fa-spinner fa-spin mr-2"></i>Loading Order...
                </>
              ) : (
                <>
                  <i className="fas fa-search mr-2"></i>Load Order
                </>
              )}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="bg-surface rounded-xl shadow-lg p-6">
        <CardContent className="pt-6">
          <h3 className="text-lg font-semibold text-secondary mb-4">
            <i className="fas fa-clock text-primary mr-2"></i>Quick Access
          </h3>
          <div className="text-center text-gray-500">
            <i className="fas fa-info-circle text-3xl mb-2"></i>
            <p>Recent orders will appear here after processing</p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
