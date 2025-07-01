import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default function Landing() {
  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-md">
        <Card className="shadow-lg">
          <CardContent className="p-8 text-center">
            <div className="mb-6">
              <i className="fas fa-warehouse text-6xl text-primary mb-4"></i>
              <h1 className="text-3xl font-bold text-secondary mb-2">
                Order Fulfillment Scanner
              </h1>
              <p className="text-secondary/70">
                Warehouse order verification system with barcode scanning
              </p>
            </div>

            <div className="space-y-4 mb-8">
              <div className="flex items-center text-left">
                <i className="fas fa-qrcode text-primary mr-3"></i>
                <span className="text-sm">Barcode & QR code scanning</span>
              </div>
              <div className="flex items-center text-left">
                <i className="fas fa-check-circle text-primary mr-3"></i>
                <span className="text-sm">Order verification & tracking</span>
              </div>
              <div className="flex items-center text-left">
                <i className="fas fa-history text-primary mr-3"></i>
                <span className="text-sm">Fulfillment history & reporting</span>
              </div>
            </div>

            <Button
              onClick={() => window.location.href = "/api/login"}
              className="w-full bg-primary hover:bg-primary-dark text-white font-semibold py-3 px-6 rounded-lg"
            >
              <i className="fas fa-sign-in-alt mr-2"></i>
              Sign In to Continue
            </Button>

            <p className="text-xs text-secondary/50 mt-4">
              Secure authentication required for warehouse access
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}