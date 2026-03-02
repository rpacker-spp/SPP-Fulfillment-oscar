import { useState, useRef, useCallback, useEffect } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useTitle } from "@/hooks/useTitle";
import { CheckCircle2, AlertCircle, XCircle, X, ScanLine } from "lucide-react";
import { format } from "date-fns";
import type { FulfillmentLog } from "@shared/schema";

type ScanStatus = "fulfilled" | "partial" | "not_found" | "error";

interface ScanHistoryEntry {
  orderId: string;
  status: ScanStatus;
  scannedAt: Date;
}

interface StatusConfig {
  label: string;
  bgClass: string;
  textClass: string;
  Icon: React.ComponentType<{ className?: string }>;
  badgeVariant: "default" | "secondary" | "destructive" | "outline";
  badgeClass: string;
}

const STATUS_CONFIG: Record<ScanStatus, StatusConfig> = {
  fulfilled: {
    label: "Complete",
    bgClass: "bg-green-500",
    textClass: "text-white",
    Icon: CheckCircle2,
    badgeVariant: "default",
    badgeClass: "bg-green-600 hover:bg-green-700 text-white",
  },
  partial: {
    label: "Partial",
    bgClass: "bg-amber-500",
    textClass: "text-white",
    Icon: AlertCircle,
    badgeVariant: "default",
    badgeClass: "bg-amber-500 hover:bg-amber-600 text-white",
  },
  not_found: {
    label: "Not Scanned",
    bgClass: "bg-red-500",
    textClass: "text-white",
    Icon: XCircle,
    badgeVariant: "destructive",
    badgeClass: "",
  },
  error: {
    label: "Error",
    bgClass: "bg-red-500",
    textClass: "text-white",
    Icon: XCircle,
    badgeVariant: "destructive",
    badgeClass: "",
  },
};

const MAX_HISTORY = 10;

function resolveStatus(logs: FulfillmentLog[]): ScanStatus {
  if (!logs || logs.length === 0) return "not_found";
  const latest = logs[0];
  if (latest.status === "fulfilled") return "fulfilled";
  if (latest.status === "partial" || latest.status === "incomplete") return "partial";
  return "not_found";
}

export default function QuickOrderStatus() {
  useTitle("Quick Order Status");

  const [inputValue, setInputValue] = useState("");
  const [overlay, setOverlay] = useState<{ orderId: string; status: ScanStatus } | null>(null);
  const [history, setHistory] = useState<ScanHistoryEntry[]>([]);
  const [isChecking, setIsChecking] = useState(false);
  const [duration, setDuration] = useState(3);

  const inputRef = useRef<HTMLInputElement>(null);
  const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const focusInput = useCallback(() => {
    setTimeout(() => inputRef.current?.focus(), 50);
  }, []);

  useEffect(() => {
    focusInput();
    return () => {
      if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
    };
  }, []);

  const clearOverlay = useCallback(() => {
    if (dismissTimerRef.current) {
      clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    }
    setOverlay(null);
    focusInput();
  }, [focusInput]);

  const showOverlay = useCallback((orderId: string, status: ScanStatus) => {
    if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
    setOverlay({ orderId, status });
    dismissTimerRef.current = setTimeout(() => {
      setOverlay(null);
      dismissTimerRef.current = null;
      focusInput();
    }, duration * 1000);
  }, [focusInput, duration]);

  const handleScan = useCallback(async (raw: string) => {
    const orderId = raw.trim();
    if (!orderId || isChecking) return;

    setInputValue("");
    setIsChecking(true);
    try {
      const res = await fetch(`/api/fulfillment-logs/order/${encodeURIComponent(orderId)}`);
      let status: ScanStatus;
      if (res.status === 404) {
        status = "not_found";
      } else if (!res.ok) {
        status = "error";
      } else {
        const logs: FulfillmentLog[] = await res.json();
        status = resolveStatus(logs);
      }
      showOverlay(orderId, status);
      setHistory(prev => [
        { orderId, status, scannedAt: new Date() },
        ...prev.slice(0, MAX_HISTORY - 1),
      ]);
    } catch {
      showOverlay(orderId, "error");
      setHistory(prev => [
        { orderId, status: "error", scannedAt: new Date() },
        ...prev.slice(0, MAX_HISTORY - 1),
      ]);
    } finally {
      setIsChecking(false);
    }
  }, [isChecking, showOverlay]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && inputValue.trim()) {
      handleScan(inputValue);
    }
  }, [inputValue, handleScan]);

  const cfg = overlay ? STATUS_CONFIG[overlay.status] : null;

  return (
    <div className="max-w-2xl mx-auto py-6 px-4">
      <div className="mb-6">
        <div className="flex items-center gap-3 mb-1">
          <ScanLine className="h-6 w-6 text-violet-600" />
          <h1 className="text-2xl font-bold text-foreground">Quick Order Status</h1>
        </div>
        <p className="text-muted-foreground text-sm ml-9">
          Scan or type an order number to instantly check its fulfilment status
        </p>
      </div>

      <Card className="mb-6">
        <CardContent className="p-6">
          <div className="space-y-2">
            <Label htmlFor="order-input" className="text-sm font-medium">
              Order Number
            </Label>
            <Input
              id="order-input"
              ref={inputRef}
              value={inputValue}
              onChange={e => setInputValue(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Scan barcode or type order number, then press Enter"
              className="text-base h-12"
              disabled={isChecking}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
            />
            <p className="text-xs text-muted-foreground">
              {isChecking
                ? "Looking up order…"
                : "Barcode scanners submit automatically. Press Enter to search manually."}
            </p>
          </div>
        </CardContent>
      </Card>

      <div className="flex items-center gap-3 mb-6">
        <span className="text-sm text-muted-foreground whitespace-nowrap">Result display time:</span>
        <div className="flex gap-1">
          {[1, 2, 3, 4, 5].map(s => (
            <Button
              key={s}
              size="sm"
              variant={duration === s ? "default" : "outline"}
              className="w-10 px-0"
              onClick={() => setDuration(s)}
            >
              {s}s
            </Button>
          ))}
        </div>
      </div>

      {history.length > 0 && (
        <Card>
          <CardContent className="p-0">
            <div className="px-4 py-3 border-b">
              <h2 className="text-sm font-semibold text-foreground">Recent Scans</h2>
            </div>
            <div className="divide-y">
              {history.map((entry, i) => {
                const c = STATUS_CONFIG[entry.status];
                return (
                  <div key={i} className="flex items-center justify-between px-4 py-3">
                    <div className="flex items-center gap-3">
                      <c.Icon className={`h-4 w-4 ${entry.status === "fulfilled" ? "text-green-600" : entry.status === "partial" ? "text-amber-500" : "text-red-500"}`} />
                      <span className="font-mono text-sm font-medium">{entry.orderId}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <Badge className={c.badgeClass || undefined} variant={c.badgeClass ? undefined : c.badgeVariant}>
                        {c.label}
                      </Badge>
                      <span className="text-xs text-muted-foreground">
                        {format(entry.scannedAt, "HH:mm:ss")}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {overlay && cfg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className={`relative w-full max-w-sm rounded-2xl ${cfg.bgClass} ${cfg.textClass} p-10 text-center shadow-2xl`}>
            <Button
              size="icon"
              variant="ghost"
              className="absolute top-3 right-3 text-white/80 hover:text-white hover:bg-white/20"
              onClick={clearOverlay}
            >
              <X className="h-5 w-5" />
            </Button>
            <cfg.Icon className="h-24 w-24 mx-auto mb-6 opacity-90" />
            <p className="text-5xl font-black tracking-tight mb-3">{cfg.label}</p>
            <p className="text-xl font-mono font-semibold opacity-80">{overlay.orderId}</p>
          </div>
        </div>
      )}
    </div>
  );
}
