import { useState, useRef, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Camera, X, FlashlightIcon as Flashlight, RotateCcw } from 'lucide-react';
import { BrowserQRCodeReader } from '@zxing/browser';

interface MobileScannerProps {
  onScanSuccess: (scannedValue: string) => void;
  onClose: () => void;
  isOpen: boolean;
}

export default function MobileScanner({ onScanSuccess, onClose, isOpen }: MobileScannerProps) {
  const [isScanning, setIsScanning] = useState(false);
  const [error, setError] = useState<string>('');
  const [hasFlash, setHasFlash] = useState(false);
  const [flashEnabled, setFlashEnabled] = useState(false);
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>('');
  
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const readerRef = useRef<BrowserQRCodeReader | null>(null);

  useEffect(() => {
    if (isOpen) {
      initializeCameras();
    } else {
      stopScanning();
    }

    return () => {
      stopScanning();
    };
  }, [isOpen]);

  const initializeCameras = async () => {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoDevices = devices.filter(device => device.kind === 'videoinput');
      setCameras(videoDevices);
      
      // Prefer back camera for barcode scanning
      const backCamera = videoDevices.find(device => 
        device.label.toLowerCase().includes('back') || 
        device.label.toLowerCase().includes('rear') ||
        device.label.toLowerCase().includes('environment')
      );
      
      setSelectedCameraId(backCamera?.deviceId || videoDevices[0]?.deviceId || '');
    } catch (err) {
      setError('Failed to access camera devices');
    }
  };

  const startScanning = async () => {
    if (!selectedCameraId) {
      setError('No camera available');
      return;
    }

    try {
      setError('');
      setIsScanning(true);

      const constraints: MediaStreamConstraints = {
        video: {
          deviceId: selectedCameraId,
          facingMode: 'environment',
          width: { ideal: 1920 },
          height: { ideal: 1080 }
        }
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
      }

      // Check for flash capability
      const track = stream.getVideoTracks()[0];
      const capabilities = track.getCapabilities();
      setHasFlash(!!(capabilities as any).torch);

      // Initialize barcode reader
      if (!readerRef.current) {
        readerRef.current = new BrowserQRCodeReader();
      }

      // Start continuous scanning
      scanContinuously();

    } catch (err) {
      setError('Failed to start camera. Please ensure camera permissions are granted.');
      setIsScanning(false);
    }
  };

  const scanContinuously = async () => {
    if (!readerRef.current || !videoRef.current || !isScanning) return;

    try {
      const result = await readerRef.current.decodeOnceFromVideoDevice(undefined, selectedCameraId);
      if (result && result.getText()) {
        onScanSuccess(result.getText());
        stopScanning();
        onClose();
        return;
      }
    } catch (err) {
      // Continue scanning even if no code is found
    }

    // Continue scanning
    if (isScanning) {
      requestAnimationFrame(scanContinuously);
    }
  };

  const stopScanning = () => {
    setIsScanning(false);
    setFlashEnabled(false);

    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    if (readerRef.current) {
      // Clean up reader
      readerRef.current = null;
    }
  };

  const toggleFlash = async () => {
    if (!streamRef.current || !hasFlash) return;

    try {
      const track = streamRef.current.getVideoTracks()[0];
      await track.applyConstraints({
        advanced: [{ torch: !flashEnabled } as any]
      });
      setFlashEnabled(!flashEnabled);
    } catch (err) {
      setError('Failed to toggle flash');
    }
  };

  const switchCamera = () => {
    const currentIndex = cameras.findIndex(cam => cam.deviceId === selectedCameraId);
    const nextIndex = (currentIndex + 1) % cameras.length;
    setSelectedCameraId(cameras[nextIndex]?.deviceId || '');
    
    if (isScanning) {
      stopScanning();
      setTimeout(() => startScanning(), 100);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black z-50 flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between p-4 bg-black/80 text-white">
        <h2 className="text-lg font-semibold">Scan Barcode</h2>
        <div className="flex items-center gap-2">
          {cameras.length > 1 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={switchCamera}
              className="text-white hover:bg-white/20"
            >
              <RotateCcw className="h-5 w-5" />
            </Button>
          )}
          {hasFlash && (
            <Button
              variant="ghost"
              size="sm"
              onClick={toggleFlash}
              className={`text-white hover:bg-white/20 ${flashEnabled ? 'bg-white/20' : ''}`}
            >
              <Flashlight className="h-5 w-5" />
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            onClick={onClose}
            className="text-white hover:bg-white/20"
          >
            <X className="h-5 w-5" />
          </Button>
        </div>
      </div>

      {/* Camera View */}
      <div className="flex-1 relative">
        {!isScanning ? (
          <div className="flex items-center justify-center h-full bg-gray-900">
            <Card className="m-4 bg-black/80 border-white/20">
              <CardContent className="p-6 text-center text-white">
                <Camera className="h-16 w-16 mx-auto mb-4 text-blue-400" />
                <h3 className="text-xl font-semibold mb-2">Ready to Scan</h3>
                <p className="text-gray-300 mb-4">
                  Position the barcode or QR code within the camera view
                </p>
                <Button onClick={startScanning} className="w-full">
                  Start Camera
                </Button>
              </CardContent>
            </Card>
          </div>
        ) : (
          <>
            <video
              ref={videoRef}
              className="w-full h-full object-cover"
              playsInline
              muted
            />
            
            {/* Scanning Overlay */}
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="relative">
                {/* Scanning frame */}
                <div className="w-64 h-64 border-2 border-white/50 relative">
                  <div className="absolute top-0 left-0 w-8 h-8 border-t-4 border-l-4 border-blue-400"></div>
                  <div className="absolute top-0 right-0 w-8 h-8 border-t-4 border-r-4 border-blue-400"></div>
                  <div className="absolute bottom-0 left-0 w-8 h-8 border-b-4 border-l-4 border-blue-400"></div>
                  <div className="absolute bottom-0 right-0 w-8 h-8 border-b-4 border-r-4 border-blue-400"></div>
                  
                  {/* Scanning line animation */}
                  <div className="absolute inset-0 overflow-hidden">
                    <div className="h-1 bg-blue-400 animate-pulse"></div>
                  </div>
                </div>
                
                <p className="text-white text-center mt-4 bg-black/50 px-4 py-2 rounded">
                  Position barcode in the frame
                </p>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Footer with instructions */}
      <div className="p-4 bg-black/80">
        {error && (
          <Alert className="mb-4 border-red-500 bg-red-500/10">
            <AlertDescription className="text-red-400">
              {error}
            </AlertDescription>
          </Alert>
        )}
        
        <div className="text-center text-white/70 text-sm">
          <p>Hold your device steady and ensure good lighting</p>
          <p>The scanner will automatically detect and scan barcodes</p>
        </div>
      </div>
    </div>
  );
}