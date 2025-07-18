import { useState, useRef, useEffect } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Camera } from "lucide-react";
import CameraScanner from "./camera-scanner";
import { useIsMobile } from "@/hooks/use-mobile";
import { PulseEffect, HoverLift } from "./micro-interactions";

interface ScannerInputProps {
  onScanSuccess: (scannedValue: string) => void;
  placeholder?: string;
  className?: string;
  showCameraOption?: boolean;
  autoSearch?: boolean;
}

export default function ScannerInput({ onScanSuccess, placeholder = "Ready to scan", className = "", showCameraOption = true, autoSearch = true }: ScannerInputProps) {
  const [isListening, setIsListening] = useState(true);
  const [scannerType, setScannerType] = useState<"keyboard" | "camera">("keyboard");
  const isMobile = useIsMobile();
  const scannerInputRef = useRef<HTMLInputElement>(null);
  const scannerTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const inputBufferRef = useRef<string>("");
  const hasProcessedScanRef = useRef<boolean>(false);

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
        
        if (scannedValue.length > 0 && !hasProcessedScanRef.current) {
          hasProcessedScanRef.current = true;
          onScanSuccess(scannedValue);
          inputBufferRef.current = "";
          
          // Clear the hidden input
          if (scannerInputRef.current) {
            scannerInputRef.current.value = "";
          }
          
          // Reset the processed flag after a brief delay
          setTimeout(() => {
            hasProcessedScanRef.current = false;
          }, 100);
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

        // Set a timeout to process the scan if no more input comes
        scannerTimeoutRef.current = setTimeout(() => {
          if (autoSearch && inputBufferRef.current.trim().length > 0 && !hasProcessedScanRef.current) {
            hasProcessedScanRef.current = true;
            onScanSuccess(inputBufferRef.current.trim());
            inputBufferRef.current = "";
            
            if (scannerInputRef.current) {
              scannerInputRef.current.value = "";
            }
            
            // Reset the processed flag after a brief delay
            setTimeout(() => {
              hasProcessedScanRef.current = false;
            }, 100);
          }
        }, 300); // 300ms timeout
      }
    };

    const handleInputChange = (event: Event) => {
      const target = event.target as HTMLInputElement;
      const value = target.value;
      
      // If the input value changes (e.g., from paste), handle it
      if (value && value !== inputBufferRef.current) {
        inputBufferRef.current = value;
        
        // Clear any existing timeout
        if (scannerTimeoutRef.current) {
          clearTimeout(scannerTimeoutRef.current);
        }

        // Set a timeout to process the scan
        scannerTimeoutRef.current = setTimeout(() => {
          if (autoSearch && inputBufferRef.current.trim().length > 0 && !hasProcessedScanRef.current) {
            hasProcessedScanRef.current = true;
            onScanSuccess(inputBufferRef.current.trim());
            inputBufferRef.current = "";
            target.value = "";
            
            // Reset the processed flag after a brief delay
            setTimeout(() => {
              hasProcessedScanRef.current = false;
            }, 100);
          }
        }, 300);
      }
    };

    document.addEventListener('keypress', handleKeyPress);
    if (scannerInputRef.current) {
      scannerInputRef.current.addEventListener('input', handleInputChange);
    }

    return () => {
      document.removeEventListener('keypress', handleKeyPress);
      if (scannerInputRef.current) {
        scannerInputRef.current.removeEventListener('input', handleInputChange);
      }
      if (scannerTimeoutRef.current) {
        clearTimeout(scannerTimeoutRef.current);
      }
    };
  }, [isListening, onScanSuccess, autoSearch, scannerType]);

  // Auto-focus the hidden input
  useEffect(() => {
    if (scannerType === "keyboard" && scannerInputRef.current) {
      scannerInputRef.current.focus();
    }
  }, [scannerType]);

  if (scannerType === "camera") {
    return (
      <div className={className}>
        <div className="mb-4">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setScannerType("keyboard")}
            className="mb-4 text-secondary border-secondary/20"
          >
            Back to Keyboard Scanner
          </Button>
        </div>
        <CameraScanner onScanSuccess={onScanSuccess} className="" />
      </div>
    );
  }

  return (
    <div className={className}>
      {showCameraOption && (
        <HoverLift intensity="light">
          <div className="flex justify-center mb-4">
            <div className={`flex bg-gray-100 rounded-lg p-1 transition-all duration-200 ${isMobile ? 'w-full' : ''}`}>
              <Button
                variant="default"
                size="sm"
                onClick={() => setScannerType("keyboard")}
                className={`rounded-md transition-all duration-200 hover:scale-105 ${isMobile ? 'flex-1' : ''}`}
              >
                Keyboard
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setScannerType("camera")}
                className={`rounded-md transition-all duration-200 hover:scale-105 ${isMobile ? 'flex-1' : ''}`}
              >
                <Camera className="h-4 w-4 mr-2" />
                Camera
              </Button>
            </div>
          </div>
        </HoverLift>
      )}
      
      {/* Hidden input for scanner */}
      <input
        ref={scannerInputRef}
        type="text"
        className="absolute opacity-0 -z-10"
        autoFocus
        tabIndex={-1}
      />
    </div>
  );
}