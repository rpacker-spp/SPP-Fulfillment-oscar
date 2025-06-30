import { useState, useRef, useEffect } from "react";
import { BrowserMultiFormatReader, NotFoundException } from "@zxing/library";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

interface CameraScannerProps {
  onScanSuccess: (scannedValue: string) => void;
  onError?: (error: string) => void;
  className?: string;
}

export default function CameraScanner({ onScanSuccess, onError, className = "" }: CameraScannerProps) {
  const [isScanning, setIsScanning] = useState(false);
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const readerRef = useRef<BrowserMultiFormatReader | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    // Initialize the barcode reader
    readerRef.current = new BrowserMultiFormatReader();
    
    return () => {
      stopScanning();
    };
  }, []);

  const startScanning = async () => {
    try {
      setError(null);
      setIsScanning(true);

      // Request camera permission
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "environment", // Use back camera
          width: { ideal: 1280 },
          height: { ideal: 720 }
        }
      });

      streamRef.current = stream;
      setHasPermission(true);

      if (videoRef.current && readerRef.current) {
        videoRef.current.srcObject = stream;
        
        // Start scanning
        readerRef.current.decodeFromVideoDevice(
          null, // Use default video device
          videoRef.current,
          (result, error) => {
            if (result) {
              const scannedText = result.getText();
              onScanSuccess(scannedText);
              stopScanning();
            }
            
            if (error && !(error instanceof NotFoundException)) {
              console.warn("Scanning error:", error);
            }
          }
        );
      }
    } catch (err) {
      console.error("Camera access error:", err);
      const errorMessage = err instanceof Error ? err.message : "Failed to access camera";
      setError(errorMessage);
      setHasPermission(false);
      setIsScanning(false);
      
      if (onError) {
        onError(errorMessage);
      }
    }
  };

  const stopScanning = () => {
    if (readerRef.current) {
      readerRef.current.reset();
    }
    
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    
    setIsScanning(false);
  };

  const handleToggleScanning = () => {
    if (isScanning) {
      stopScanning();
    } else {
      startScanning();
    }
  };

  return (
    <div className={className}>
      <Card className="bg-surface rounded-xl shadow-lg overflow-hidden">
        <div className="relative">
          {isScanning ? (
            <div className="relative">
              <video
                ref={videoRef}
                className="w-full h-80 object-cover bg-black"
                autoPlay
                playsInline
                muted
              />
              
              {/* Scanning overlay */}
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="border-2 border-primary border-dashed rounded-lg w-64 h-64 flex items-center justify-center">
                  <div className="text-center text-white">
                    <i className="fas fa-crosshairs text-4xl mb-2"></i>
                    <p className="text-sm font-medium">Position barcode in frame</p>
                  </div>
                </div>
              </div>
              
              {/* Stop button */}
              <div className="absolute top-4 right-4">
                <Button
                  onClick={stopScanning}
                  variant="destructive"
                  size="sm"
                  className="rounded-full"
                >
                  <i className="fas fa-times mr-2"></i>Stop
                </Button>
              </div>
            </div>
          ) : (
            <div className="h-80 bg-gray-100 flex items-center justify-center">
              <div className="text-center">
                <i className="fas fa-camera text-6xl text-gray-400 mb-4"></i>
                <h3 className="text-lg font-semibold text-secondary mb-2">Camera Scanner</h3>
                <p className="text-gray-600 mb-4">
                  Use your device's camera to scan barcodes
                </p>
                
                {error && (
                  <div className="bg-red-50 border border-red-200 rounded-lg p-3 mb-4 max-w-sm mx-auto">
                    <div className="flex items-center">
                      <i className="fas fa-exclamation-triangle text-red-500 mr-2"></i>
                      <p className="text-sm text-red-700">{error}</p>
                    </div>
                  </div>
                )}
                
                {hasPermission === false && (
                  <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 mb-4 max-w-sm mx-auto">
                    <div className="text-center">
                      <i className="fas fa-camera-retro text-yellow-600 mb-2"></i>
                      <p className="text-sm text-yellow-700 mb-2">
                        Camera access is required for scanning
                      </p>
                      <p className="text-xs text-yellow-600">
                        Please allow camera permission when prompted
                      </p>
                    </div>
                  </div>
                )}
                
                <Button
                  onClick={startScanning}
                  className="bg-primary hover:bg-primary-dark text-white"
                  disabled={isScanning}
                >
                  <i className="fas fa-camera mr-2"></i>Start Camera
                </Button>
              </div>
            </div>
          )}
        </div>
        
        {/* Status indicator */}
        <div className="p-4 border-t border-gray-200">
          <div className="flex items-center justify-center">
            <div className={`inline-flex items-center px-3 py-1 rounded-full text-sm ${
              isScanning 
                ? 'bg-green-100 text-green-800' 
                : 'bg-gray-100 text-gray-600'
            }`}>
              <div className={`w-2 h-2 rounded-full mr-2 ${
                isScanning ? 'bg-green-500 animate-pulse' : 'bg-gray-400'
              }`}></div>
              {isScanning ? 'Scanning Active' : 'Camera Inactive'}
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}