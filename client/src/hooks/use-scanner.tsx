import { useState, useEffect, useRef } from "react";

interface UseScannerOptions {
  onScan: (scannedValue: string) => void;
  timeout?: number;
  enabled?: boolean;
}

export function useScanner({ onScan, timeout = 300, enabled = true }: UseScannerOptions) {
  const [isListening, setIsListening] = useState(enabled);
  const inputBufferRef = useRef<string>("");
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    setIsListening(enabled);
  }, [enabled]);

  useEffect(() => {
    if (!isListening) return;

    const handleKeyPress = (event: KeyboardEvent) => {
      // Ignore input if user is typing in a form field
      const target = event.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) {
        return;
      }

      // Handle Enter key (scanner typically sends this at the end)
      if (event.key === 'Enter') {
        event.preventDefault();
        const scannedValue = inputBufferRef.current.trim();
        
        if (scannedValue.length > 0) {
          onScan(scannedValue);
          inputBufferRef.current = "";
        }
        return;
      }

      // Build up the scanned value
      if (event.key.length === 1) { // Only single character keys
        inputBufferRef.current += event.key;
        
        // Clear any existing timeout
        if (timeoutRef.current) {
          clearTimeout(timeoutRef.current);
        }
        
        // Set a timeout to clear the buffer if input stops (manual typing detection)
        timeoutRef.current = setTimeout(() => {
          inputBufferRef.current = "";
        }, timeout);
      }
    };

    document.addEventListener('keypress', handleKeyPress);
    
    return () => {
      document.removeEventListener('keypress', handleKeyPress);
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, [isListening, onScan, timeout]);

  return {
    isListening,
    setIsListening
  };
}
