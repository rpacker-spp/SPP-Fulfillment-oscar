import { useState, useRef, useEffect } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Smartphone, Camera, X } from "lucide-react";
import CameraScanner from "./camera-scanner";
import MobileScanner from "./mobile-scanner";
import { useIsMobile } from "@/hooks/use-mobile";

interface ScannerInputProps {
  onScanSuccess: (scannedValue: string) => void;
  placeholder?: string;
  className?: string;
  showCameraOption?: boolean;
  autoSearch?: boolean;
}

export default function ScannerInput({ onScanSuccess, placeholder = "Ready to scan", className = "", showCameraOption = true, autoSearch = true }: ScannerInputProps) {
  const [isListening, setIsListening] = useState(true);
  const [scannerType, setScannerType] = useState<"keyboard" | "camera" | "mobile">("keyboard");
  const [showMobileScanner, setShowMobileScanner] = useState(false);
  const isMobile = useIsMobile();
  const scannerInputRef = useRef<HTMLInputElement>(null);
  const scannerTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const inputBufferRef = useRef<string>("");

  useEffect(() => {
    if (scannerType !== "keyboard") return;

    const handleKeyPress = (event: KeyboardEvent) => {
      if (!isListening) return;

      // Focus the hidden input to capture scanner input
      if (scannerInputRef.current && document.activeElement !== scannerInputRef.current) {
        scannerInputRef.current.focus();
      }

      // Handle Enter key (scanner typically sends this at the end)
      if (event.key === 'Enter') {
        event.preventDefault();
        const scannedValue = inputBufferRef.current.trim();
        
        if (scannedValue.length > 0) {
          onScanSuccess(scannedValue);
          inputBufferRef.current = "";
          
          // Clear the hidden input
          if (scannerInputRef.current) {
            scannerInputRef.current.value = "";
          }
        }
        return;
      }

      // Build up the scanned value
      if (event.key.length === 1) { // Only single character keys
        inputBufferRef.current += event.key;
        
        // Clear any existing timeout
        if (scannerTimeoutRef.current) {
          clearTimeout(scannerTimeoutRef.current);
        }
        
        // Set a timeout to clear the buffer if input stops (manual typing detection)
        scannerTimeoutRef.current = setTimeout(() => {
          inputBufferRef.current = "";
        }, 300);
      }
    };

    document.addEventListener('keypress', handleKeyPress);
    
    return () => {
      document.removeEventListener('keypress', handleKeyPress);
      if (scannerTimeoutRef.current) {
        clearTimeout(scannerTimeoutRef.current);
      }
    };
  }, [isListening, onScanSuccess, scannerType]);

  if (scannerType === "camera") {
    return (
      <div className={className}>
        {showCameraOption && (
          <div className="flex justify-center mb-4">
            <div className={`flex bg-gray-100 rounded-lg p-1 ${isMobile ? 'w-full' : ''}`}>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setScannerType("keyboard")}
                className={`rounded-md ${isMobile ? 'flex-1' : ''}`}
              >
                Keyboard
              </Button>
              <Button
                variant="default"
                size="sm"
                onClick={() => setScannerType("camera")}
                className={`rounded-md ${isMobile ? 'flex-1' : ''}`}
              >
                <Camera className="h-4 w-4 mr-2" />
                Camera
              </Button>
              {isMobile && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setScannerType("mobile");
                    setShowMobileScanner(true);
                  }}
                  className="rounded-md flex-1"
                >
                  <Smartphone className="h-4 w-4 mr-2" />
                  Native
                </Button>
              )}
            </div>
          </div>
        )}
        <CameraScanner onScanSuccess={onScanSuccess} className="" />
      </div>
    );
  }

  return (
    <div className={className}>
      {/* Mobile Scanner Modal */}
      <MobileScanner
        isOpen={showMobileScanner}
        onClose={() => {
          setShowMobileScanner(false);
          setScannerType("keyboard");
        }}
        onScanSuccess={(value) => {
          onScanSuccess(value);
          setShowMobileScanner(false);
          setScannerType("keyboard");
        }}
      />

      {showCameraOption && (
        <div className="flex justify-center mb-4">
          <div className={`flex bg-gray-100 rounded-lg p-1 ${isMobile ? 'w-full' : ''}`}>
            <Button
              variant="default"
              size="sm"
              onClick={() => setScannerType("keyboard")}
              className={`rounded-md ${isMobile ? 'flex-1' : ''}`}
            >
              Keyboard
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setScannerType("camera")}
              className={`rounded-md ${isMobile ? 'flex-1' : ''}`}
            >
              <Camera className="h-4 w-4 mr-2" />
              Camera
            </Button>
            {isMobile && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setScannerType("mobile");
                  setShowMobileScanner(true);
                }}
                className="rounded-md flex-1"
              >
                <Smartphone className="h-4 w-4 mr-2" />
                Native
              </Button>
            )}
          </div>
        </div>
      )}
      
      <Card className="bg-blue-50 border-2 border-dashed border-primary rounded-xl p-6 text-center">
        <i className="fas fa-qrcode text-4xl text-primary mb-3"></i>
        <p className="text-lg font-medium text-secondary mb-2">Scan barcode</p>
        <p className="text-sm text-gray-600">{placeholder}</p>
        
        {/* Hidden input for scanner */}
        <input
          ref={scannerInputRef}
          type="text"
          className="absolute opacity-0 -z-10"
          autoFocus
          tabIndex={-1}
        />
        
        <div className="mt-4">
          <div className={`inline-flex items-center px-3 py-1 rounded-full text-sm ${
            isListening 
              ? 'bg-green-100 text-green-800' 
              : 'bg-gray-100 text-gray-600'
          }`}>
            <div className={`w-2 h-2 rounded-full mr-2 ${
              isListening ? 'bg-green-500 animate-pulse' : 'bg-gray-400'
            }`}></div>
            {isListening ? 'Scanner Ready' : 'Scanner Disabled'}
          </div>
        </div>
      </Card>
    </div>
  );
}
