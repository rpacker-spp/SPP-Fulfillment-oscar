import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default function Landing() {
  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-md">
        <Card className="shadow-lg">
          <CardContent className="p-8 text-center">
            <div className="mb-6">
              <img 
                src="https://cdn11.bigcommerce.com/s-js3ghti4c3/images/stencil/250x50/spp-logo-250x50_1708928977__12655.original.png" 
                alt="SuperPharmacyPlus Logo" 
                className="mx-auto mb-4 h-12 w-auto object-contain"
              />
              <h1 className="font-bold text-secondary mb-2 text-[24px]">SuperPharmacyPlus</h1>
              <p className="text-secondary/70">Fulfillment Team App</p>
            </div>

            

            <Button
              onClick={() => window.location.href = "/api/login"}
              className="w-full bg-primary hover:bg-primary-dark text-white font-semibold py-3 px-6 rounded-lg"
            >
              <i className="fas fa-sign-in-alt mr-2"></i>
              Sign In to Continue
            </Button>

            <p className="text-xs text-secondary/50 mt-4">
              Secure authentication required for fulfillment access
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}