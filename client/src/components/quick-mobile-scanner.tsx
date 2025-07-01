import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Smartphone, Scan, X } from 'lucide-react';
import MobileScanner from './mobile-scanner';
import { useIsMobile } from '@/hooks/use-mobile';

interface QuickMobileScannerProps {
  onScanSuccess: (scannedValue: string) => void;
  title?: string;
  description?: string;
  className?: string;
}

export default function QuickMobileScanner({ 
  onScanSuccess, 
  title = "Quick Scan",
  description = "Tap to open native scanner",
  className = "" 
}: QuickMobileScannerProps) {
  const [showScanner, setShowScanner] = useState(false);
  const isMobile = useIsMobile();

  if (!isMobile) {
    return null; // Only show on mobile devices
  }

  return (
    <>
      <MobileScanner
        isOpen={showScanner}
        onClose={() => setShowScanner(false)}
        onScanSuccess={(value) => {
          onScanSuccess(value);
          setShowScanner(false);
        }}
      />

      <Card className={`bg-gradient-to-r from-blue-500 to-blue-600 text-white border-0 ${className}`}>
        <CardContent className="p-0">
          <Button
            onClick={() => setShowScanner(true)}
            className="w-full h-full bg-transparent hover:bg-white/10 border-0 p-6 text-left"
            variant="ghost"
          >
            <div className="flex items-center gap-4">
              <div className="flex-shrink-0">
                <div className="bg-white/20 rounded-full p-3">
                  <Scan className="h-8 w-8" />
                </div>
              </div>
              <div className="flex-1">
                <h3 className="text-xl font-semibold mb-1">{title}</h3>
                <p className="text-blue-100 text-sm">{description}</p>
              </div>
              <div className="flex-shrink-0">
                <Smartphone className="h-6 w-6 text-blue-200" />
              </div>
            </div>
          </Button>
        </CardContent>
      </Card>
    </>
  );
}