import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import MobileHeader from "@/components/mobile-header";
import { useIsMobile } from "@/hooks/use-mobile";

export default function ApiTest() {
  const [orderId, setOrderId] = useState("465877");
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState<string>("");
  const { toast } = useToast();
  const isMobile = useIsMobile();

  const testBigCommerceConnection = async () => {
    setIsLoading(true);
    setError("");
    setResult(null);

    try {
      const response = await fetch('/api/bigcommerce/test');
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || `HTTP ${response.status}`);
      }
      
      const data = await response.json();
      setResult(data);
      toast({
        title: "Success",
        description: "BigCommerce API connection test successful"
      });
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : "Unknown error";
      setError(errorMessage);
      toast({
        title: "Error",
        description: errorMessage,
        variant: "destructive"
      });
    } finally {
      setIsLoading(false);
    }
  };

  const testOrderLookup = async () => {
    if (!orderId.trim()) {
      toast({
        title: "Error", 
        description: "Please enter an order ID",
        variant: "destructive"
      });
      return;
    }

    setIsLoading(true);
    setError("");
    setResult(null);

    try {
      const response = await fetch(`/api/orders/${orderId}`);
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || `HTTP ${response.status}`);
      }
      
      const data = await response.json();
      setResult(data);
      toast({
        title: "Success",
        description: `Order ${orderId} found successfully`
      });
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : "Unknown error";
      setError(errorMessage);
      toast({
        title: "Error",
        description: errorMessage,
        variant: "destructive"
      });
    } finally {
      setIsLoading(false);
    }
  };

  if (isMobile) {
    return (
      <div className="min-h-screen bg-background">
        <MobileHeader title="API Test" showBackButton />
        
        <div className="p-4 space-y-6">
          <Card>
            <CardContent className="p-6">
              <h3 className="font-semibold mb-4">BigCommerce Connection Test</h3>
              <Button 
                onClick={testBigCommerceConnection}
                disabled={isLoading}
                className="w-full"
              >
                {isLoading ? "Testing..." : "Test Connection"}
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6">
              <h3 className="font-semibold mb-4">Order Lookup Test</h3>
              <div className="space-y-4">
                <div>
                  <Label htmlFor="orderId">Order ID</Label>
                  <Input
                    id="orderId"
                    value={orderId}
                    onChange={(e) => setOrderId(e.target.value)}
                    placeholder="Enter order ID"
                  />
                </div>
                <Button 
                  onClick={testOrderLookup}
                  disabled={isLoading || !orderId.trim()}
                  className="w-full"
                >
                  {isLoading ? "Looking up..." : "Test Order Lookup"}
                </Button>
              </div>
            </CardContent>
          </Card>

          {error && (
            <Card className="border-red-200 bg-red-50">
              <CardContent className="p-6">
                <h4 className="font-semibold text-red-800 mb-2">Error</h4>
                <p className="text-red-700 text-sm">{error}</p>
              </CardContent>
            </Card>
          )}

          {result && (
            <Card className="border-green-200 bg-green-50">
              <CardContent className="p-6">
                <h4 className="font-semibold text-green-800 mb-2">Result</h4>
                <pre className="text-green-700 text-xs overflow-auto">
                  {JSON.stringify(result, null, 2)}
                </pre>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <h1 className="text-2xl font-bold mb-6">BigCommerce API Test</h1>
      
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardContent className="p-6">
            <h3 className="font-semibold mb-4">BigCommerce Connection Test</h3>
            <Button 
              onClick={testBigCommerceConnection}
              disabled={isLoading}
              className="w-full"
            >
              {isLoading ? "Testing..." : "Test Connection"}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <h3 className="font-semibold mb-4">Order Lookup Test</h3>
            <div className="space-y-4">
              <div>
                <Label htmlFor="orderId">Order ID</Label>
                <Input
                  id="orderId"
                  value={orderId}
                  onChange={(e) => setOrderId(e.target.value)}
                  placeholder="Enter order ID"
                />
              </div>
              <Button 
                onClick={testOrderLookup}
                disabled={isLoading || !orderId.trim()}
                className="w-full"
              >
                {isLoading ? "Looking up..." : "Test Order Lookup"}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {error && (
        <Card className="mt-6 border-red-200 bg-red-50">
          <CardContent className="p-6">
            <h4 className="font-semibold text-red-800 mb-2">Error</h4>
            <p className="text-red-700">{error}</p>
          </CardContent>
        </Card>
      )}

      {result && (
        <Card className="mt-6 border-green-200 bg-green-50">
          <CardContent className="p-6">
            <h4 className="font-semibold text-green-800 mb-2">Result</h4>
            <pre className="text-green-700 text-sm overflow-auto max-h-96">
              {JSON.stringify(result, null, 2)}
            </pre>
          </CardContent>
        </Card>
      )}
    </div>
  );
}