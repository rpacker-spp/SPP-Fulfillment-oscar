import React, { useState, useEffect, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { useToast } from "@/hooks/use-toast";
import {
  RefreshCw,
  Settings,
  Package,
  Users,
  Warehouse,
  TrendingUp,
  ShoppingCart,
  AlertCircle,
  AlertTriangle,
  Clock,
  Database,
  CheckCircle2,
  XCircle,
  Info,
  Activity,
  Search,
  Play,
  Pause,
  Download,
  Upload,
  Eye,
  Edit3,
  MapPin,
  Send,
  Copy,
  Code,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Hash,
  Loader2,
  ScanBarcode,
  RotateCcw,
  MoreVertical,
  Trash2
} from "lucide-react";

interface FredSettings {
  id: number;
  environment: string;
  fredApiKey: string | null;
  fredApiUrl: string;
  enabled: boolean;
  autoSyncEnabled: boolean;
  autoSyncStartHour: number;
  autoSyncEndHour: number;
  batchSize: number;
  syncIntervalMinutes: number;
  itemSyncEnabled: boolean;
  stockSyncEnabled: boolean;
  supplierSyncEnabled: boolean;
  invoiceSyncEnabled: boolean;
  categorySyncEnabled: boolean;
  orderSyncEnabled: boolean;
  syncOrderStatuses: string[];
  dryRunMode: boolean;
  syncFromDate?: string; // Date to sync data from (YYYY-MM-DD)
  minOrderId?: number | string | null; // Minimum BC order ID to sync (null = no block)
  tenderCode?: string; // Fred POS tender code for POSSALE (e.g. 'eCOM', 'CASH')
  orderSweepEnabled?: boolean;
  internationalTaxFree?: boolean;
  lowStockThreshold?: number;
  usingSecrets?: boolean;
  apiKeyConfigured?: boolean;
  scheduledSyncFrequency?: string;
  scheduledSyncTime?: string;
  scheduledSyncDay?: number;
  scheduledSyncFields?: string[];
  lastScheduledSyncAt?: string;
  resolvedApiUrl?: string | null;
}

interface SyncStatus {
  dataType: string;
  lastSyncedAt?: string;
  lastSuccessfulSync?: string;
  lastFailedSync?: string;
  lastError?: string;
  recordCount: number;
  syncDuration?: number;
  syncStatus: string;
}

interface ManualReviewItem {
  id: number;
  bigcommerceOrderId: string;
  orderDate: string;
  orderStatus: string;
  customerName: string;
  orderTotal: string;
  reviewStatus: string;
  reviewReason: string;
  unmappedSkus: any[];
  priority: number;
}

interface FredItemSearchResult {
  source: 'synced' | 'seed';
  itemId?: number;
  code: string;
  barcode?: string | null;
  hqId?: number | null;
  itemName?: string | null;
  stockOnHand?: number | null;
}

interface FredItemSearchModalProps {
  open: boolean;
  onClose: () => void;
  bcSku: string;
  onMapped: (mapping: { bigcommerceSku: string; fredItemId?: string; fredBarcode?: string; fredHqId?: number }) => Promise<void>;
}

function FredItemSearchModal({ open, onClose, bcSku, onMapped }: FredItemSearchModalProps) {
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [freeTextId, setFreeTextId] = useState('');
  const [saving, setSaving] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, 350);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [query]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setDebouncedQuery('');
      setFreeTextId('');
      setSaving(false);
    }
  }, [open, bcSku]);

  const { data: results = [], isLoading } = useQuery<FredItemSearchResult[]>({
    queryKey: ['/api/admin/fred/items/search', debouncedQuery],
    queryFn: () => debouncedQuery
      ? fetch(`/api/admin/fred/items/search?q=${encodeURIComponent(debouncedQuery)}`, { credentials: 'include' }).then(r => r.json())
      : Promise.resolve([]),
    enabled: debouncedQuery.length >= 2,
  });

  async function handleSelectRow(row: FredItemSearchResult) {
    setSaving(true);
    try {
      let fredItemId: string | undefined;
      let fredBarcode: string | undefined = row.barcode ?? undefined;
      if (row.itemId != null) {
        fredItemId = String(row.itemId);
      } else if (/^\d+$/.test(row.code)) {
        fredItemId = row.code;
      } else {
        fredItemId = undefined;
        if (!fredBarcode) fredBarcode = row.code;
      }
      await onMapped({
        bigcommerceSku: bcSku,
        fredItemId,
        fredBarcode,
        fredHqId: row.hqId ?? undefined,
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleFreeTextMap() {
    const val = freeTextId.trim();
    if (!val) return;
    setSaving(true);
    try {
      const isNumeric = /^\d+$/.test(val);
      await onMapped({
        bigcommerceSku: bcSku,
        fredItemId: isNumeric ? val : undefined,
        fredBarcode: isNumeric ? undefined : val,
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v && !saving) onClose(); }}>
      <DialogContent className="max-w-2xl max-h-[80vh] flex flex-col gap-0">
        <DialogHeader className="pb-3">
          <DialogTitle>Map SKU: <span className="font-mono text-primary">{bcSku}</span></DialogTitle>
          <DialogDescription>Search by name, Fred Code, HqID, or barcode to find the matching Fred item.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3 overflow-hidden flex-1">
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              className="pl-8"
              placeholder="Search name, code, HqID, barcode…"
              value={query}
              onChange={e => setQuery(e.target.value)}
              autoFocus
            />
          </div>
          <div className="overflow-y-auto flex-1 border rounded-md min-h-[200px] max-h-[320px]">
            {isLoading && (
              <div className="flex items-center justify-center h-24 text-muted-foreground text-sm">
                <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Searching…
              </div>
            )}
            {!isLoading && debouncedQuery.length >= 2 && results.length === 0 && (
              <div className="flex items-center justify-center h-24 text-muted-foreground text-sm">
                No results found
              </div>
            )}
            {!isLoading && debouncedQuery.length < 2 && (
              <div className="flex items-center justify-center h-24 text-muted-foreground text-sm">
                Type at least 2 characters to search
              </div>
            )}
            {results.length > 0 && (
              <table className="w-full text-sm">
                <thead className="bg-muted sticky top-0">
                  <tr>
                    <th className="text-left px-3 py-2 font-medium">Name</th>
                    <th className="text-left px-3 py-2 font-medium">Fred Code</th>
                    <th className="text-left px-3 py-2 font-medium">Match ID</th>
                    <th className="text-right px-3 py-2 font-medium">Stock</th>
                    <th className="px-3 py-2"></th>
                  </tr>
                </thead>
                <tbody>
                  {results.map((row, i) => {
                    let matchBadge: { label: string; value: string | number } | null = null;
                    if (row.hqId != null) {
                      matchBadge = { label: 'HqID', value: row.hqId };
                    } else if (row.barcode) {
                      matchBadge = { label: 'Barcode', value: row.barcode };
                    } else if (row.itemId != null) {
                      matchBadge = { label: 'Item ID', value: row.itemId };
                    } else if (/^\d+$/.test(row.code)) {
                      matchBadge = { label: 'Item ID', value: row.code };
                    } else {
                      matchBadge = { label: 'Barcode', value: row.code };
                    }
                    return (
                      <tr
                        key={i}
                        className={`border-t ${saving ? 'opacity-50 pointer-events-none' : 'hover:bg-muted/50 cursor-pointer'}`}
                        onClick={() => !saving && handleSelectRow(row)}
                      >
                        <td className="px-3 py-2">
                          <span className="font-medium">{row.itemName || '—'}</span>
                          {row.source === 'seed' && (
                            <Badge variant="secondary" className="ml-2 text-xs py-0 h-4">Seed</Badge>
                          )}
                        </td>
                        <td className="px-3 py-2 font-mono text-xs">{row.code}</td>
                        <td className="px-3 py-2">
                          {matchBadge && (
                            <Badge variant="outline" className="text-xs font-mono py-0 h-5">
                              {matchBadge.label}: {matchBadge.value}
                            </Badge>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right">{row.stockOnHand ?? '—'}</td>
                        <td className="px-3 py-2">
                          <Button size="sm" variant="default" className="h-6 px-2 text-xs" disabled={saving} onClick={e => { e.stopPropagation(); handleSelectRow(row); }}>
                            {saving ? <Loader2 className="w-3 h-3 animate-spin" /> : 'Select'}
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
          <div className="border-t pt-3">
            <p className="text-xs text-muted-foreground mb-2">Can't find it? Map by numeric Fred Item ID or non-numeric barcode/code:</p>
            <div className="flex gap-2">
              <Input
                className="font-mono"
                placeholder="Numeric ID → Item ID; other → stored as barcode"
                value={freeTextId}
                onChange={e => setFreeTextId(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') handleFreeTextMap(); }}
              />
              <Button variant="secondary" onClick={handleFreeTextMap} disabled={!freeTextId.trim() || saving}>
                {saving ? <><Loader2 className="w-3 h-3 mr-1 animate-spin" />Saving…</> : 'Map by ID'}
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function FredIntegration() {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState("overview");
  const tabsScrollRef = useRef<HTMLDivElement>(null);
  const [showTabsFade, setShowTabsFade] = useState(true);
  const [settings, setSettings] = useState<Partial<FredSettings>>({});
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [itemsPage, setItemsPage] = useState(0);
  const [bcFilter, setBcFilter] = useState<"all" | "in_bc" | "not_in_bc">("all");
  const [partialSyncFields, setPartialSyncFields] = useState<string[]>([]);
  const [suppliersModalOpen, setSuppliersModalOpen] = useState(false);
  const [supplierSearch, setSupplierSearch] = useState("");
  const [editingItem, setEditingItem] = useState<any | null>(null);
  const [editItemForm, setEditItemForm] = useState({ hqId: "", barcode: "" });
  const [newBarcodeInput, setNewBarcodeInput] = useState("");

  const [resetCatalogueOpen, setResetCatalogueOpen] = useState(false);
  const [resetItemsOpen, setResetItemsOpen] = useState(false);

  // CSV seed upload state
  const [seedUploadResult, setSeedUploadResult] = useState<{ total: number; loaded: number; skipped: number; errors: string[] } | null>(null);
  const [seedUploadLoading, setSeedUploadLoading] = useState(false);
  const [seedUnresolvedPage, setSeedUnresolvedPage] = useState(0);
  const SEEDS_PER_PAGE = 50;

  // Saved SKU mappings search state (settings tab)
  const [savedMappingsSearch, setSavedMappingsSearch] = useState('');
  const [debouncedMappingsSearch, setDebouncedMappingsSearch] = useState('');
  const savedMappingsDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // SKU mapping modal state
  const [skuMappingModal, setSkuMappingModal] = useState<{
    open: boolean;
    bcSku: string;
    reviewItemId: number | null;
    pendingSkus: string[];
  }>({ open: false, bcSku: '', reviewItemId: null, pendingSkus: [] });

  function openSkuModal(bcSku: string, reviewItemId: number) {
    setSkuMappingModal({ open: true, bcSku, reviewItemId, pendingSkus: [] });
  }

  function openSkuModalForAll(skus: string[], reviewItemId: number) {
    if (skus.length === 0) return;
    setSkuMappingModal({ open: true, bcSku: skus[0], reviewItemId, pendingSkus: skus.slice(1) });
  }

  async function handleSkuMapped(mapping: { bigcommerceSku: string; fredItemId?: string; fredBarcode?: string; fredHqId?: number }) {
    await createSkuMappingMutation.mutateAsync(mapping);
    setSkuMappingModal(prev => {
      if (prev.pendingSkus.length > 0) {
        return { open: true, bcSku: prev.pendingSkus[0], reviewItemId: prev.reviewItemId, pendingSkus: prev.pendingSkus.slice(1) };
      }
      return { open: false, bcSku: '', reviewItemId: prev.reviewItemId, pendingSkus: [] };
    });
  }

  useEffect(() => {
    if (!skuMappingModal.open && skuMappingModal.reviewItemId !== null && skuMappingModal.pendingSkus.length === 0 && skuMappingModal.bcSku === '') {
      const idToRetry = skuMappingModal.reviewItemId;
      resolveReviewMutation.mutate({ id: idToRetry, action: "resolve_and_retry" });
      setSkuMappingModal({ open: false, bcSku: '', reviewItemId: null, pendingSkus: [] });
    }
  }, [skuMappingModal.open, skuMappingModal.reviewItemId, skuMappingModal.bcSku]);

  const { data: catalogueCounts, isLoading: catalogueCountsLoading } = useQuery<{
    fredItems: number; fredSuppliers: number; fredItemBarcodes: number; fredStockLevels: number; fredSkuMappings: number;
  }>({
    queryKey: ["/api/admin/fred/catalogue-counts"],
    queryFn: async () => {
      const response = await fetch("/api/admin/fred/catalogue-counts", { credentials: "include" });
      if (!response.ok) throw new Error("Failed to fetch counts");
      return response.json();
    },
    enabled: resetCatalogueOpen || resetItemsOpen,
    staleTime: 0,
  });

  const { data: seedStats, refetch: refetchSeedStats } = useQuery<{ total: number; resolved: number; unresolved: number }>({
    queryKey: ["/api/admin/fred/item-seeds/stats"],
    queryFn: async () => {
      const res = await fetch("/api/admin/fred/item-seeds/stats", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch seed stats");
      return res.json();
    },
    enabled: activeTab === "items",
    staleTime: 30000,
  });

  const { data: unresolvedSeeds, refetch: refetchUnresolvedSeeds } = useQuery<{
    seeds: any[]; total: number; resolved: number; unresolved: number;
  }>({
    queryKey: ["/api/admin/fred/item-seeds/unresolved", seedUnresolvedPage],
    queryFn: async () => {
      const res = await fetch(`/api/admin/fred/item-seeds/unresolved?limit=${SEEDS_PER_PAGE}&offset=${seedUnresolvedPage * SEEDS_PER_PAGE}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch unresolved seeds");
      return res.json();
    },
    enabled: activeTab === "items" && (seedStats?.total ?? 0) > 0,
    staleTime: 30000,
  });

  // Test Suite state
  const [testSuiteOpen, setTestSuiteOpen] = useState(false);
  const [testEnvironment, setTestEnvironment] = useState<'dev' | 'prod'>('dev');
  const [testItemLimit, setTestItemLimit] = useState(50);
  const [testItemForceFullSync, setTestItemForceFullSync] = useState(true);
  const [testItemResult, setTestItemResult] = useState<any | null>(null);
  const [testItemRunning, setTestItemRunning] = useState(false);
  const [testSupplierLimit, setTestSupplierLimit] = useState(50);
  const [testSupplierResult, setTestSupplierResult] = useState<any | null>(null);
  const [testSupplierRunning, setTestSupplierRunning] = useState(false);
  const [testOrderId, setTestOrderId] = useState("");
  const [testOrderResult, setTestOrderResult] = useState<any | null>(null);
  const [testOrderRunning, setTestOrderRunning] = useState(false);
  const [testReverseResult, setTestReverseResult] = useState<any | null>(null);
  const [testReverseRunning, setTestReverseRunning] = useState(false);
  const [testPossaleResult, setTestPossaleResult] = useState<any | null>(null);
  const [testPossaleRunning, setTestPossaleRunning] = useState(false);

  // Fetch Fred settings
  const { data: fredSettings, isLoading: settingsLoading } = useQuery({
    queryKey: ["/api/admin/fred/settings"],
    queryFn: async () => {
      const response = await fetch("/api/admin/fred/settings", {
        credentials: "include"
      });
      if (!response.ok) throw new Error("Failed to fetch settings");
      return response.json();
    }
  });

  // Fetch sync status — poll every 5s while any sync is running, every 15min otherwise
  const { data: syncStatuses, refetch: refetchStatus } = useQuery({
    queryKey: ["/api/admin/fred/sync-status"],
    queryFn: async () => {
      const response = await fetch("/api/admin/fred/sync-status", {
        credentials: "include"
      });
      if (!response.ok) throw new Error("Failed to fetch sync status");
      return response.json();
    },
    refetchInterval: (query) => {
      const data = query.state.data as any[] | undefined;
      const isSyncing = data?.some((s: any) => s.syncStatus === "syncing");
      return isSyncing ? 5000 : 900000;
    }
  });

  // Live count of rows in fred_items (not the stale per-page API count)
  const { data: fredItemsCount, isLoading: fredItemsCountLoading } = useQuery<{ count: number }>({
    queryKey: ["/api/admin/fred/items/count"],
    queryFn: async () => {
      const response = await fetch("/api/admin/fred/items/count", {
        credentials: "include"
      });
      if (!response.ok) throw new Error("Failed to fetch items count");
      return response.json();
    },
    staleTime: 60000,
  });

  // Fetch manual review queue
  const { data: manualReviewQueue } = useQuery({
    queryKey: ["/api/admin/fred/manual-review"],
    queryFn: async () => {
      const response = await fetch("/api/admin/fred/manual-review", {
        credentials: "include"
      });
      if (!response.ok) throw new Error("Failed to fetch manual review queue");
      return response.json();
    },
    staleTime: 0,
    refetchInterval: 30000,
  });

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
      setItemsPage(0);
    }, 400);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    if (savedMappingsDebounceRef.current) clearTimeout(savedMappingsDebounceRef.current);
    savedMappingsDebounceRef.current = setTimeout(() => {
      setDebouncedMappingsSearch(savedMappingsSearch.trim());
    }, 350);
    return () => { if (savedMappingsDebounceRef.current) clearTimeout(savedMappingsDebounceRef.current); };
  }, [savedMappingsSearch]);

  const { data: savedMappings = [], isLoading: savedMappingsLoading } = useQuery<any[]>({
    queryKey: ['/api/admin/fred/sku-mappings', debouncedMappingsSearch],
    queryFn: () => debouncedMappingsSearch
      ? fetch(`/api/admin/fred/sku-mappings?search=${encodeURIComponent(debouncedMappingsSearch)}`, { credentials: 'include' }).then(r => r.json())
      : Promise.resolve([]),
    enabled: activeTab === 'settings' && debouncedMappingsSearch.length >= 2,
  });

  const ITEMS_PER_PAGE = 100;

  const { data: fredItemsData, isLoading: itemsLoading } = useQuery({
    queryKey: ["/api/admin/fred/items", debouncedSearch, itemsPage, bcFilter],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (debouncedSearch) params.append("search", debouncedSearch);
      params.append("limit", String(ITEMS_PER_PAGE));
      params.append("offset", String(itemsPage * ITEMS_PER_PAGE));
      if (bcFilter !== "all") params.append("bcStatus", bcFilter);
      
      const response = await fetch(`/api/admin/fred/items?${params}`, {
        credentials: "include"
      });
      if (!response.ok) throw new Error("Failed to fetch items");
      return response.json();
    },
    enabled: activeTab === "items"
  });

  const totalPages = fredItemsData ? Math.ceil(fredItemsData.total / ITEMS_PER_PAGE) : 0;

  // Update settings mutation
  const updateSettingsMutation = useMutation({
    mutationFn: (settings: Partial<FredSettings>) =>
      apiRequest("PUT", "/api/admin/fred/settings", settings),
    onSuccess: () => {
      toast({
        title: "Success",
        description: "Fred settings updated successfully"
      });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/fred/settings"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/fred/eligible-orders"] });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive"
      });
    }
  });

  // Manual sync mutation
  const manualSyncMutation = useMutation({
    mutationFn: (dataType: string) =>
      apiRequest("POST", "/api/admin/fred/sync/manual", { dataType }),
    onSuccess: (_, dataType) => {
      toast({
        title: "Sync Started",
        description: `Manual sync for ${dataType} has been initiated`
      });
      refetchStatus();
    },
    onError: (error: Error) => {
      toast({
        title: "Sync Failed",
        description: error.message,
        variant: "destructive"
      });
    }
  });

  // Partial sync mutation
  const partialSyncMutation = useMutation({
    mutationFn: (fields: string[]) =>
      apiRequest("POST", "/api/admin/fred/sync/partial", { fields }),
    onSuccess: (_, fields) => {
      toast({
        title: "Partial Sync Started",
        description: `Syncing: ${fields.join(', ')}`
      });
      refetchStatus();
    },
    onError: (error: Error) => {
      toast({
        title: "Sync Failed",
        description: error.message,
        variant: "destructive"
      });
    }
  });

  const { data: connectionStatus, isLoading: connectionLoading } = useQuery({
    queryKey: ["/api/admin/fred/connection-status"],
    queryFn: async () => {
      const response = await fetch("/api/admin/fred/test-connection", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({})
      });
      if (!response.ok) return { connected: false };
      return { connected: true };
    },
    refetchInterval: 300000,
    retry: false
  });

  const testConnectionMutation = useMutation({
    mutationFn: (env?: 'dev' | 'prod') =>
      apiRequest("POST", "/api/admin/fred/test-connection", { environment: env }),
    onSuccess: () => {
      toast({
        title: "Connection Successful",
        description: "Fred API connection test passed"
      });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/fred/connection-status"] });
    },
    onError: (error: Error) => {
      toast({
        title: "Connection Failed",
        description: error.message,
        variant: "destructive"
      });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/fred/connection-status"] });
    }
  });

  // Resolve manual review mutation
  const resolveReviewMutation = useMutation({
    mutationFn: async ({ id, action }: { id: number; action: string }) => {
      const response = await apiRequest("POST", `/api/admin/fred/manual-review/${id}`, { action });
      return response.json();
    },
    onSuccess: (data: any) => {
      if (data.syncResult) {
        if (data.syncResult.success) {
          toast({
            title: "Order Synced to Fred",
            description: `Order synced successfully. Transaction: ${data.syncResult.fredTransactionNumber || 'N/A'}`
          });
        } else {
          toast({
            title: "Sync Failed — Order Kept in Review",
            description: data.syncResult.error || data.syncError || "Order sync failed. Fix the issue and try again.",
            variant: "destructive"
          });
        }
      } else if (data.syncError) {
        toast({
          title: "Sync Failed — Order Kept in Review",
          description: data.syncError,
          variant: "destructive"
        });
      } else {
        toast({
          title: "Success",
          description: "Manual review item resolved"
        });
      }
      queryClient.invalidateQueries({ queryKey: ["/api/admin/fred/manual-review"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/fred/order-sync-logs"] });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive"
      });
    }
  });

  // Create SKU mapping mutation
  const createSkuMappingMutation = useMutation({
    mutationFn: (mapping: { 
      bigcommerceSku: string; 
      fredItemId?: string; 
      fredBarcode?: string; 
      fredHqId?: number 
    }) =>
      apiRequest("POST", "/api/admin/fred/sku-mappings", mapping),
    onSuccess: () => {
      toast({
        title: "Success",
        description: "SKU mapping created successfully"
      });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/fred/manual-review"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/fred/sku-mappings"] });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive"
      });
    }
  });

  // Update a Fred item's identifiers (HQID / primary barcode)
  const updateFredItemMutation = useMutation({
    mutationFn: ({ itemId, hqId, barcode }: { itemId: number; hqId?: string; barcode?: string }) =>
      apiRequest("PUT", `/api/admin/fred/items/${itemId}`, { hqId, barcode }),
    onSuccess: () => {
      toast({ title: "Item updated" });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/fred/items"] });
      setEditingItem(null);
    },
    onError: (error: Error) => toast({ title: "Error", description: error.message, variant: "destructive" })
  });

  // Add a barcode to a Fred item
  const addBarcodeMutation = useMutation({
    mutationFn: ({ itemId, barcode }: { itemId: number; barcode: string }) =>
      apiRequest("POST", `/api/admin/fred/items/${itemId}/barcodes`, { barcode }),
    onSuccess: (_, vars) => {
      toast({ title: "Barcode added" });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/fred/items"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/fred/items/barcodes", vars.itemId] });
      setNewBarcodeInput("");
    },
    onError: (error: Error) => toast({ title: "Error", description: error.message, variant: "destructive" })
  });

  // Deactivate a barcode from a Fred item
  const deactivateBarcodeMutation = useMutation({
    mutationFn: ({ itemId, barcode }: { itemId: number; barcode: string }) =>
      apiRequest("DELETE", `/api/admin/fred/items/${itemId}/barcodes/${encodeURIComponent(barcode)}`, {}),
    onSuccess: (_, vars) => {
      toast({ title: "Barcode removed" });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/fred/items/barcodes", vars.itemId] });
    },
    onError: (error: Error) => toast({ title: "Error", description: error.message, variant: "destructive" })
  });

  // Reset catalogue mutation
  const resetCatalogueMutation = useMutation({
    mutationFn: () => apiRequest("DELETE", "/api/admin/fred/reset-catalogue"),
    onSuccess: () => {
      setResetCatalogueOpen(false);
      toast({
        title: "Catalogue Reset",
        description: "Fred catalogue data has been cleared successfully. Re-sync to repopulate."
      });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/fred/items"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/fred/suppliers"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/fred/sync-status"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/fred/sku-mappings"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/fred/catalogue-counts"] });
    },
    onError: (error: Error) => {
      toast({
        title: "Reset Failed",
        description: error.message,
        variant: "destructive"
      });
    }
  });

  // Clear items only mutation (items + barcodes, leaves suppliers/SKU mappings intact)
  const resetItemsMutation = useMutation({
    mutationFn: () => apiRequest("DELETE", "/api/admin/fred/reset-items"),
    onSuccess: () => {
      setResetItemsOpen(false);
      toast({
        title: "Items Cleared",
        description: "Fred items and barcodes have been cleared. Suppliers and SKU mappings are intact. Re-sync items to repopulate."
      });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/fred/items"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/fred/sync-status"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/fred/catalogue-counts"] });
    },
    onError: (error: Error) => {
      toast({
        title: "Clear Failed",
        description: error.message,
        variant: "destructive"
      });
    }
  });

  // Single item refresh mutation
  const [refreshingItemId, setRefreshingItemId] = useState<number | null>(null);
  const refreshItemMutation = useMutation({
    mutationFn: (itemId: number) =>
      apiRequest("POST", "/api/admin/fred/sync-item", { itemId }),
    onSuccess: (_, itemId) => {
      toast({ title: "Item refreshed", description: `Item #${itemId} updated from Fred` });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/fred/items"] });
      setRefreshingItemId(null);
    },
    onError: (error: Error) => {
      toast({ title: "Refresh failed", description: error.message, variant: "destructive" });
      setRefreshingItemId(null);
    }
  });

  // Retry order sync mutation
  const retryOrderSyncMutation = useMutation({
    mutationFn: (orderId: string) =>
      apiRequest("POST", `/api/admin/fred/sync-order/${orderId}`, { dryRun: false }),
    onSuccess: () => {
      toast({
        title: "Success",
        description: "Order synced successfully to Fred POS"
      });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/fred/manual-review"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/fred/order-sync-logs"] });
    },
    onError: (error: Error) => {
      toast({
        title: "Sync Failed",
        description: error.message,
        variant: "destructive"
      });
    }
  });

  useEffect(() => {
    if (fredSettings) {
      setSettings(fredSettings);
    }
  }, [fredSettings]);

  useEffect(() => {
    const container = tabsScrollRef.current;
    if (!container) return;
    const activeEl = container.querySelector<HTMLElement>('[data-state="active"]');
    if (activeEl) {
      activeEl.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
    }
  }, [activeTab]);

  const handleTabsScroll = () => {
    const el = tabsScrollRef.current;
    if (!el) return;
    setShowTabsFade(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  };

  useEffect(() => {
    const el = tabsScrollRef.current;
    if (!el) return;
    const check = () => setShowTabsFade(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const handleSeedCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSeedUploadLoading(true);
    setSeedUploadResult(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const response = await fetch("/api/admin/fred/item-seeds/upload", {
        method: "POST",
        credentials: "include",
        body: formData,
      });
      const data = await response.json();
      if (!response.ok) {
        toast({ title: "Upload Failed", description: data.error, variant: "destructive" });
      } else {
        setSeedUploadResult(data);
        toast({ title: "CSV Uploaded", description: `Loaded ${data.loaded} seeds from ${data.total} rows` });
        refetchSeedStats();
        refetchUnresolvedSeeds();
      }
    } catch (err) {
      toast({ title: "Upload Error", description: String(err), variant: "destructive" });
    } finally {
      setSeedUploadLoading(false);
      e.target.value = "";
    }
  };

  const getSyncStatusBadge = (status: string) => {
    switch (status) {
      case "success":
        return <Badge className="bg-green-500"><CheckCircle2 className="w-3 h-3 mr-1" /> Success</Badge>;
      case "syncing":
        return <Badge className="bg-blue-500"><RefreshCw className="w-3 h-3 mr-1 animate-spin" /> Syncing</Badge>;
      case "failed":
        return <Badge className="bg-red-500"><XCircle className="w-3 h-3 mr-1" /> Failed</Badge>;
      default:
        return <Badge className="bg-gray-500"><Info className="w-3 h-3 mr-1" /> Idle</Badge>;
    }
  };

  const formatDate = (dateString?: string) => {
    if (!dateString) return "Never";
    const date = new Date(dateString);
    return date.toLocaleDateString('en-GB') + ' ' + date.toLocaleTimeString('en-GB');
  };

  const formatDuration = (ms?: number) => {
    if (!ms) return "-";
    if (ms < 1000) return `${ms}ms`;
    if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
    return `${(ms / 60000).toFixed(1)}m`;
  };

  return (
    <div className="container mx-auto p-6 max-w-7xl">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-6">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Fred POS Integration</h1>
          <div className="flex flex-wrap items-center gap-2 mt-1">
            <p className="text-muted-foreground">
              Manage bi-directional sync between BigCommerce and Fred POS
            </p>
            {fredSettings && (
              <>
                {fredSettings.environment === 'prod' ? (
                  <Badge className="bg-green-600 text-white text-xs px-2 py-0.5">LIVE</Badge>
                ) : (
                  <Badge className="bg-orange-500 text-white text-xs px-2 py-0.5">DEV</Badge>
                )}
                {fredSettings.dryRunMode && (
                  <Badge className="bg-red-600 text-white text-xs px-2 py-0.5">DRY RUN</Badge>
                )}
                {fredSettings.resolvedApiUrl && (
                  <span className="text-xs text-muted-foreground font-mono truncate max-w-xs hidden lg:inline" title={fredSettings.resolvedApiUrl}>
                    {fredSettings.resolvedApiUrl}
                  </span>
                )}
              </>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2 flex-shrink-0">
          <Button
            variant="outline"
            onClick={() => testConnectionMutation.mutate()}
            disabled={testConnectionMutation.isPending}
          >
            <Activity className="w-4 h-4 mr-2" />
            Test Connection
          </Button>
          {connectionLoading ? (
            <Badge className="bg-yellow-500 text-white px-3 py-1">
              <Loader2 className="w-4 h-4 mr-1 animate-spin" />
              Checking...
            </Badge>
          ) : connectionStatus?.connected ? (
            <Badge className="bg-green-500 text-white px-3 py-1">
              <CheckCircle2 className="w-4 h-4 mr-1" />
              Connected
            </Badge>
          ) : (
            <Badge className="bg-red-500 text-white px-3 py-1">
              <XCircle className="w-4 h-4 mr-1" />
              Disconnected
            </Badge>
          )}
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <div className="relative">
          <div
            ref={tabsScrollRef}
            className="overflow-x-auto pb-px"
            onScroll={handleTabsScroll}
          >
            <TabsList className="flex w-max min-w-full">
              <TabsTrigger value="overview" className="flex-1">Overview</TabsTrigger>
              <TabsTrigger value="settings" className="flex-1">Settings</TabsTrigger>
              <TabsTrigger value="items" className="flex-1">Items</TabsTrigger>
              <TabsTrigger value="stock" className="flex-1">Stock</TabsTrigger>
              <TabsTrigger value="orders" className="flex-1">Orders</TabsTrigger>
              <TabsTrigger value="manual-review" className="flex-1">
                Manual Review 
                {manualReviewQueue && manualReviewQueue.length > 0 && (
                  <Badge className="ml-2 bg-red-500 text-white">{manualReviewQueue.length}</Badge>
                )}
              </TabsTrigger>
              <TabsTrigger value="logs" className="flex-1">Logs</TabsTrigger>
            </TabsList>
          </div>
          {showTabsFade && (
            <div className="pointer-events-none absolute right-0 top-0 h-full w-10 bg-gradient-to-l from-background to-transparent" />
          )}
        </div>

        <TabsContent value="overview" className="mt-6">
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {/* Sync Status Cards */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center">
                  <Package className="w-5 h-5 mr-2" />
                  Items Sync
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {syncStatuses?.find((s: SyncStatus) => s.dataType === "items") ? (
                    <>
                      {getSyncStatusBadge(syncStatuses.find((s: SyncStatus) => s.dataType === "items")?.syncStatus || "idle")}
                      <p className="text-sm text-muted-foreground">
                        Last sync: {formatDate(syncStatuses.find((s: SyncStatus) => s.dataType === "items")?.lastSyncedAt)}
                      </p>
                      <p className="text-sm">
                        Records: {fredItemsCountLoading ? "…" : (fredItemsCount?.count ?? 0).toLocaleString()}
                      </p>
                    </>
                  ) : (
                    <p className="text-sm text-muted-foreground">Not synced yet</p>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => manualSyncMutation.mutate("items")}
                    disabled={manualSyncMutation.isPending}
                  >
                    <RefreshCw className="w-4 h-4 mr-1" />
                    Manual Sync
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center">
                  <TrendingUp className="w-5 h-5 mr-2" />
                  Price &amp; Stock (Frequent)
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {syncStatuses?.find((s: SyncStatus) => s.dataType === "priceStock") ? (
                    <>
                      {getSyncStatusBadge(syncStatuses.find((s: SyncStatus) => s.dataType === "priceStock")?.syncStatus || "idle")}
                      <p className="text-sm text-muted-foreground">
                        Last sync: {formatDate(syncStatuses.find((s: SyncStatus) => s.dataType === "priceStock")?.lastSyncedAt)}
                      </p>
                      <p className="text-sm">
                        Updates: {syncStatuses.find((s: SyncStatus) => s.dataType === "priceStock")?.recordCount || 0}
                      </p>
                      <p className="text-xs text-muted-foreground">Via ProductInventoryPricing (1-day delta)</p>
                    </>
                  ) : (
                    <p className="text-sm text-muted-foreground">Not synced yet</p>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => manualSyncMutation.mutate("priceStock")}
                    disabled={manualSyncMutation.isPending}
                  >
                    <RefreshCw className="w-4 h-4 mr-1" />
                    Manual Sync
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center">
                  <Users className="w-5 h-5 mr-2" />
                  Suppliers
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {syncStatuses?.find((s: SyncStatus) => s.dataType === "suppliers") ? (
                    <>
                      {getSyncStatusBadge(syncStatuses.find((s: SyncStatus) => s.dataType === "suppliers")?.syncStatus || "idle")}
                      <p className="text-sm text-muted-foreground">
                        Last sync: {formatDate(syncStatuses.find((s: SyncStatus) => s.dataType === "suppliers")?.lastSyncedAt)}
                      </p>
                      <p className="text-sm">
                        Records: {syncStatuses.find((s: SyncStatus) => s.dataType === "suppliers")?.recordCount || 0}
                      </p>
                    </>
                  ) : (
                    <p className="text-sm text-muted-foreground">Not synced yet</p>
                  )}
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => manualSyncMutation.mutate("suppliers")}
                      disabled={manualSyncMutation.isPending}
                    >
                      <RefreshCw className="w-4 h-4 mr-1" />
                      Manual Sync
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setSuppliersModalOpen(true)}
                    >
                      <Warehouse className="w-4 h-4 mr-1" />
                      View Suppliers
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center">
                  <Package className="w-5 h-5 mr-2" />
                  Supplier Reorder Codes
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {syncStatuses?.find((s: SyncStatus) => s.dataType === "supplierItems") ? (
                    <>
                      {getSyncStatusBadge(syncStatuses.find((s: SyncStatus) => s.dataType === "supplierItems")?.syncStatus || "idle")}
                      <p className="text-sm text-muted-foreground">
                        Last sync: {formatDate(syncStatuses.find((s: SyncStatus) => s.dataType === "supplierItems")?.lastSyncedAt)}
                      </p>
                      <p className="text-sm">
                        Records: {syncStatuses.find((s: SyncStatus) => s.dataType === "supplierItems")?.recordCount || 0}
                      </p>
                      <p className="text-xs text-muted-foreground">Via supplierItems-async (1-day delta)</p>
                    </>
                  ) : (
                    <p className="text-sm text-muted-foreground">Not synced yet</p>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => manualSyncMutation.mutate("supplierItems")}
                    disabled={manualSyncMutation.isPending}
                  >
                    <RefreshCw className="w-4 h-4 mr-1" />
                    Manual Sync
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Manual Review Card */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center">
                  <AlertTriangle className="w-5 h-5 mr-2 text-orange-500" />
                  Manual Review
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {manualReviewQueue && manualReviewQueue.length > 0 ? (
                    <>
                      <p className="text-3xl font-bold text-orange-500">{manualReviewQueue.length}</p>
                      <p className="text-sm text-muted-foreground">
                        {manualReviewQueue.length === 1 ? "order" : "orders"} awaiting SKU mapping
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="text-3xl font-bold text-green-600">0</p>
                      <p className="text-sm text-muted-foreground">All orders resolved</p>
                    </>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setActiveTab("manual-review")}
                  >
                    View Queue
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Manual Review Alert */}
          {manualReviewQueue && manualReviewQueue.length > 0 && (
            <Alert className="mt-6">
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>Manual Review Required</AlertTitle>
              <AlertDescription>
                {manualReviewQueue.length} order(s) require manual SKU mapping before they can be synced to Fred POS.
                <Button
                  variant="link"
                  className="pl-1"
                  onClick={() => setActiveTab("manual-review")}
                >
                  Review Now →
                </Button>
              </AlertDescription>
            </Alert>
          )}

          {/* Sync Schedule Info */}
          <Card className="mt-6">
            <CardHeader>
              <CardTitle className="flex items-center">
                <Clock className="w-5 h-5 mr-2" />
                Sync Schedule
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <p className="text-sm font-semibold">Auto Sync</p>
                  <p className="text-sm text-muted-foreground">
                    {settings.autoSyncEnabled ? "Enabled" : "Disabled"}
                  </p>
                </div>
                <div>
                  <p className="text-sm font-semibold">Order Sync Hours</p>
                  <p className="text-sm text-muted-foreground">
                    {settings.autoSyncStartHour || 20}:00 - {settings.autoSyncEndHour || 7}:00
                  </p>
                </div>
                <div>
                  <p className="text-sm font-semibold">Sync Interval</p>
                  <p className="text-sm text-muted-foreground">
                    Every {settings.syncIntervalMinutes || 60} minutes
                  </p>
                </div>
                <div>
                  <p className="text-sm font-semibold">Environment</p>
                  <Badge variant={settings.environment === "prod" ? "destructive" : "default"}>
                    {(settings.environment || "dev").toUpperCase()}
                  </Badge>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="settings" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle>Fred POS Settings</CardTitle>
              <CardDescription>
                Configure your Fred POS integration settings and sync preferences
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Security Alert for Replit Secrets */}
              {settings.apiKeyConfigured ? (
                <Alert className="border-green-500 bg-green-50 dark:bg-green-950">
                  <CheckCircle2 className="h-4 w-4 text-green-600" />
                  <AlertTitle>Secure Credential Storage</AlertTitle>
                  <AlertDescription>
                    Fred API key is securely stored in Replit Secrets.
                    Keys are resolved by environment: DEV uses <strong>FRED_API_KEY_DEV</strong>,
                    LIVE uses <strong>FRED_API_KEY_LIVE</strong>, with <strong>FRED_API_KEY</strong> as fallback.
                    To update keys, go to Replit Secrets in your project settings.
                  </AlertDescription>
                </Alert>
              ) : (
                <Alert className="border-red-500 bg-red-50 dark:bg-red-950">
                  <AlertCircle className="h-4 w-4 text-red-600" />
                  <AlertTitle>API Key Not Configured</AlertTitle>
                  <AlertDescription>
                    No Fred API key is set. Add credentials to Replit Secrets before Fred integration will work.
                    For DEV: <strong>FRED_API_KEY_DEV</strong> + <strong>FRED_SUBSCRIPTION_KEY_DEV</strong>.
                    For LIVE: <strong>FRED_API_KEY_LIVE</strong> + <strong>FRED_SUBSCRIPTION_KEY_LIVE</strong>.
                    Fallback (both envs): <strong>FRED_API_KEY</strong> + <strong>FRED_SUBSCRIPTION_KEY</strong>.
                    API keys cannot be saved in settings — they must be stored in Replit Secrets only.
                  </AlertDescription>
                </Alert>
              )}

              {/* Environment Settings */}
              <div className="space-y-4">
                <h3 className="text-lg font-semibold">Environment</h3>

                {/* Environment status bar */}
                <div className="flex flex-wrap items-center gap-3 p-3 rounded-lg border bg-muted/30">
                  {fredSettings?.environment === 'prod' ? (
                    <Badge className="bg-green-600 text-white text-sm px-3 py-1">LIVE</Badge>
                  ) : (
                    <Badge className="bg-orange-500 text-white text-sm px-3 py-1">DEV</Badge>
                  )}
                  {fredSettings?.dryRunMode && (
                    <Badge className="bg-red-600 text-white text-sm px-3 py-1">DRY RUN</Badge>
                  )}
                  {fredSettings?.resolvedApiUrl && (
                    <span className="text-xs text-muted-foreground font-mono truncate max-w-xs" title={fredSettings.resolvedApiUrl}>
                      {fredSettings.resolvedApiUrl}
                    </span>
                  )}
                  <div className="ml-auto">
                    {fredSettings?.environment === 'prod' ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => updateSettingsMutation.mutate({ environment: 'dev' })}
                        disabled={updateSettingsMutation.isPending}
                      >
                        Switch to DEV
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-green-600 text-green-700 hover:bg-green-50 dark:hover:bg-green-950"
                        onClick={() => updateSettingsMutation.mutate({ environment: 'prod' })}
                        disabled={updateSettingsMutation.isPending}
                      >
                        Switch to LIVE
                      </Button>
                    )}
                  </div>
                </div>

                <div>
                  <Label htmlFor="environment">Environment</Label>
                  <Select
                    value={settings.environment || "dev"}
                    onValueChange={(value) => setSettings({ ...settings, environment: value })}
                  >
                    <SelectTrigger id="environment">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="dev">Development (QAT)</SelectItem>
                      <SelectItem value="prod">Production</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground mt-1">
                    Select the Fred POS environment to connect to
                  </p>
                </div>
              </div>

              {/* Sync Settings */}
              <div className="space-y-4">
                <h3 className="text-lg font-semibold">Sync Configuration</h3>
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="space-y-0.5">
                      <Label>Enable Fred Integration</Label>
                      <p className="text-sm text-muted-foreground">
                        Master switch for all Fred POS features
                      </p>
                    </div>
                    <Switch
                      checked={settings.enabled || false}
                      onCheckedChange={(checked) => setSettings({ ...settings, enabled: checked })}
                    />
                  </div>

                  <div className="flex items-center justify-between">
                    <div className="space-y-0.5">
                      <Label>Auto Sync</Label>
                      <p className="text-sm text-muted-foreground">
                        Automatically sync data on schedule
                      </p>
                    </div>
                    <Switch
                      checked={settings.autoSyncEnabled || false}
                      onCheckedChange={(checked) => setSettings({ ...settings, autoSyncEnabled: checked })}
                    />
                  </div>

                  <div className="flex items-center justify-between">
                    <div className="space-y-0.5">
                      <Label>Dry Run Mode</Label>
                      <p className="text-sm text-muted-foreground">
                        Test without actually sending to Fred
                      </p>
                    </div>
                    <Switch
                      checked={settings.dryRunMode || false}
                      onCheckedChange={(checked) => setSettings({ ...settings, dryRunMode: checked })}
                    />
                  </div>

                  <div className="flex items-center justify-between">
                    <div className="space-y-0.5">
                      <Label>Order Sweep Monitoring</Label>
                      <p className="text-sm text-muted-foreground">
                        Automatically sync orders when status changes to Shipped/Completed
                      </p>
                    </div>
                    <Switch
                      checked={settings.orderSweepEnabled || false}
                      onCheckedChange={(checked) => setSettings({ ...settings, orderSweepEnabled: checked })}
                    />
                  </div>

                  <div className="flex items-center justify-between">
                    <div className="space-y-0.5">
                      <Label>Remove Tax for International Orders</Label>
                      <p className="text-sm text-muted-foreground">
                        Orders shipping outside Australia will be sent to Fred with tax = 0, keeping the inclusive price unchanged
                      </p>
                    </div>
                    <Switch
                      checked={settings.internationalTaxFree || false}
                      onCheckedChange={(checked) => setSettings({ ...settings, internationalTaxFree: checked })}
                    />
                  </div>

                  <div>
                    <Label htmlFor="syncFromDate">Sync From Date</Label>
                    <Input
                      id="syncFromDate"
                      type="date"
                      value={settings.syncFromDate || ""}
                      onChange={(e) => setSettings({ ...settings, syncFromDate: e.target.value })}
                      placeholder="YYYY-MM-DD"
                    />
                    <p className="text-xs text-muted-foreground mt-1">
                      Only sync Fred data from this date forward (leave empty for all data)
                    </p>
                  </div>

                  <div>
                    <Label htmlFor="minOrderId">Minimum Order ID</Label>
                    <Input
                      id="minOrderId"
                      type="number"
                      min="1"
                      step="1"
                      value={settings.minOrderId ?? ""}
                      onChange={(e) => setSettings({ ...settings, minOrderId: e.target.value === "" ? null : e.target.value })}
                      placeholder="e.g. 525011"
                    />
                    <p className="text-xs text-muted-foreground mt-1">
                      Orders below this BigCommerce order ID will never be pushed to Fred POS (leave empty to allow all orders)
                    </p>
                  </div>

                  <div>
                    <Label htmlFor="tenderCode">Tender Code</Label>
                    <Input
                      id="tenderCode"
                      type="text"
                      value={settings.tenderCode || 'eCOM'}
                      onChange={(e) => setSettings({ ...settings, tenderCode: e.target.value })}
                      placeholder="eCOM"
                    />
                    <p className="text-xs text-muted-foreground mt-1">
                      Fred POS tender code used in the POSSALE payload (defaults to <code className="font-mono">eCOM</code> if left empty)
                    </p>
                  </div>
                </div>

                {/* Data Sync Toggles */}
                <div className="space-y-2">
                  <h4 className="text-sm font-semibold">Data Sync Types</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="flex items-center space-x-2">
                      <Switch
                        id="itemSync"
                        checked={settings.itemSyncEnabled || false}
                        onCheckedChange={(checked) => setSettings({ ...settings, itemSyncEnabled: checked })}
                      />
                      <Label htmlFor="itemSync">Items</Label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Switch
                        id="stockSync"
                        checked={settings.stockSyncEnabled || false}
                        onCheckedChange={(checked) => setSettings({ ...settings, stockSyncEnabled: checked })}
                      />
                      <Label htmlFor="stockSync">Stock Levels</Label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Switch
                        id="supplierSync"
                        checked={settings.supplierSyncEnabled || false}
                        onCheckedChange={(checked) => setSettings({ ...settings, supplierSyncEnabled: checked })}
                      />
                      <Label htmlFor="supplierSync">Suppliers</Label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Switch
                        id="invoiceSync"
                        checked={settings.invoiceSyncEnabled || false}
                        onCheckedChange={(checked) => setSettings({ ...settings, invoiceSyncEnabled: checked })}
                      />
                      <Label htmlFor="invoiceSync">Invoices</Label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Switch
                        id="orderSync"
                        checked={settings.orderSyncEnabled || false}
                        onCheckedChange={(checked) => setSettings({ ...settings, orderSyncEnabled: checked })}
                      />
                      <Label htmlFor="orderSync">Order Push</Label>
                    </div>
                  </div>
                </div>

                {/* Partial Sync */}
                <div className="space-y-3 border rounded-lg p-4 bg-muted/30">
                  <h4 className="text-sm font-semibold flex items-center gap-2">
                    <RefreshCw className="w-4 h-4" />
                    Partial Sync (On Demand)
                  </h4>
                  <p className="text-xs text-muted-foreground">
                    Select specific data types to sync without running a full sync
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {[
                      { id: 'items', label: 'Items/Products' },
                      { id: 'stock', label: 'Stock (SOH)' },
                      { id: 'price', label: 'Pricing' },
                      { id: 'suppliers', label: 'Suppliers' },
                      { id: 'categories', label: 'Categories' },
                      { id: 'invoices', label: 'Invoices' }
                    ].map(field => (
                      <div key={field.id} className="flex items-center space-x-2">
                        <input
                          type="checkbox"
                          id={`partial-${field.id}`}
                          checked={partialSyncFields.includes(field.id)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setPartialSyncFields([...partialSyncFields, field.id]);
                            } else {
                              setPartialSyncFields(partialSyncFields.filter(f => f !== field.id));
                            }
                          }}
                          className="rounded border-gray-300"
                        />
                        <Label htmlFor={`partial-${field.id}`} className="text-sm">{field.label}</Label>
                      </div>
                    ))}
                  </div>
                  <Button
                    size="sm"
                    onClick={() => partialSyncMutation.mutate(partialSyncFields)}
                    disabled={partialSyncFields.length === 0 || partialSyncMutation.isPending}
                  >
                    {partialSyncMutation.isPending ? (
                      <RefreshCw className="w-4 h-4 mr-1 animate-spin" />
                    ) : (
                      <Play className="w-4 h-4 mr-1" />
                    )}
                    Run Partial Sync ({partialSyncFields.length} selected)
                  </Button>
                </div>

                {/* Scheduled Sync Settings */}
                <div className="space-y-4 border rounded-lg p-4 bg-muted/30">
                  <h4 className="text-sm font-semibold flex items-center gap-2">
                    <Clock className="w-4 h-4" />
                    Scheduled Sync
                  </h4>
                  <p className="text-xs text-muted-foreground">
                    Configure automatic syncs to run at a specific time (AEST timezone)
                  </p>
                  
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <Label htmlFor="syncFrequency">Frequency</Label>
                      <Select
                        value={settings.scheduledSyncFrequency || "off"}
                        onValueChange={(value) => setSettings({ ...settings, scheduledSyncFrequency: value })}
                      >
                        <SelectTrigger id="syncFrequency">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="off">Off</SelectItem>
                          <SelectItem value="daily">Daily</SelectItem>
                          <SelectItem value="weekly">Weekly</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label htmlFor="syncTime">Sync Time (AEST)</Label>
                      <Input
                        id="syncTime"
                        type="time"
                        value={settings.scheduledSyncTime || "02:00"}
                        onChange={(e) => setSettings({ ...settings, scheduledSyncTime: e.target.value })}
                      />
                    </div>
                    {settings.scheduledSyncFrequency === "weekly" && (
                      <div>
                        <Label htmlFor="syncDay">Day of Week</Label>
                        <Select
                          value={String(settings.scheduledSyncDay ?? 1)}
                          onValueChange={(value) => setSettings({ ...settings, scheduledSyncDay: parseInt(value) })}
                        >
                          <SelectTrigger id="syncDay">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="0">Sunday</SelectItem>
                            <SelectItem value="1">Monday</SelectItem>
                            <SelectItem value="2">Tuesday</SelectItem>
                            <SelectItem value="3">Wednesday</SelectItem>
                            <SelectItem value="4">Thursday</SelectItem>
                            <SelectItem value="5">Friday</SelectItem>
                            <SelectItem value="6">Saturday</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    )}
                  </div>

                  {settings.scheduledSyncFrequency !== "off" && (
                    <div className="space-y-2">
                      <Label className="text-sm">Fields to include in scheduled sync:</Label>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                        {[
                          { id: 'items', label: 'Items/Products' },
                          { id: 'supplierItems', label: 'Reorder Codes' },
                          { id: 'suppliers', label: 'Suppliers' },
                          { id: 'categories', label: 'Categories' },
                          { id: 'invoices', label: 'Invoices' }
                        ].map(field => (
                          <div key={field.id} className="flex items-center space-x-2">
                            <input
                              type="checkbox"
                              id={`sched-${field.id}`}
                              checked={(settings.scheduledSyncFields || ['items', 'supplierItems', 'suppliers', 'categories', 'invoices']).includes(field.id)}
                              onChange={(e) => {
                                const current = settings.scheduledSyncFields || ['items', 'supplierItems', 'suppliers', 'categories', 'invoices'];
                                if (e.target.checked) {
                                  setSettings({ ...settings, scheduledSyncFields: [...current, field.id] });
                                } else {
                                  setSettings({ ...settings, scheduledSyncFields: current.filter(f => f !== field.id) });
                                }
                              }}
                              className="rounded border-gray-300"
                            />
                            <Label htmlFor={`sched-${field.id}`} className="text-sm">{field.label}</Label>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {settings.lastScheduledSyncAt && (
                    <p className="text-xs text-muted-foreground">
                      Last scheduled sync: {formatDate(settings.lastScheduledSyncAt)}
                    </p>
                  )}
                </div>

                {/* Timing Settings */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <Label htmlFor="startHour">Start Hour (24h)</Label>
                    <Input
                      id="startHour"
                      type="number"
                      min="0"
                      max="23"
                      value={settings.autoSyncStartHour || 20}
                      onChange={(e) => setSettings({ ...settings, autoSyncStartHour: parseInt(e.target.value) })}
                    />
                  </div>
                  <div>
                    <Label htmlFor="endHour">End Hour (24h)</Label>
                    <Input
                      id="endHour"
                      type="number"
                      min="0"
                      max="23"
                      value={settings.autoSyncEndHour || 7}
                      onChange={(e) => setSettings({ ...settings, autoSyncEndHour: parseInt(e.target.value) })}
                    />
                  </div>
                  <div>
                    <Label htmlFor="batchSize">Batch Size</Label>
                    <Input
                      id="batchSize"
                      type="number"
                      min="1"
                      max="100"
                      value={settings.batchSize || 10}
                      onChange={(e) => setSettings({ ...settings, batchSize: parseInt(e.target.value) })}
                    />
                  </div>
                  <div>
                    <Label htmlFor="lowStockThreshold">Low Stock Alert Threshold</Label>
                    <Input
                      id="lowStockThreshold"
                      type="number"
                      min="0"
                      max="1000"
                      value={settings.lowStockThreshold ?? 10}
                      onChange={(e) => setSettings({ ...settings, lowStockThreshold: parseInt(e.target.value) })}
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end space-x-2">
                <Button
                  variant="outline"
                  onClick={() => setSettings(fredSettings || {})}
                >
                  Cancel
                </Button>
                <Button
                  onClick={() => updateSettingsMutation.mutate(settings)}
                  disabled={updateSettingsMutation.isPending}
                >
                  Save Settings
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Test Suite Card — collapsible */}
          <Collapsible open={testSuiteOpen} onOpenChange={setTestSuiteOpen}>
          <Card className="mt-6">
            <CardHeader>
              <CollapsibleTrigger asChild>
                <div className="flex items-center justify-between cursor-pointer select-none">
                  <CardTitle className="flex items-center gap-2">
                    <Activity className="w-5 h-5" />
                    Test Suite
                  </CardTitle>
                  <ChevronDown className={`w-4 h-4 text-muted-foreground transition-transform duration-200 ${testSuiteOpen ? 'rotate-180' : ''}`} />
                </div>
              </CollapsibleTrigger>
              <CardDescription>
                Run individual sync steps with configurable limits. Use the DEV / LIVE toggle below to target either environment independently of the global setting. Results are returned synchronously.
              </CardDescription>
            </CardHeader>
            <CollapsibleContent>
            <CardContent className="space-y-6">
              {/* Environment override for test suite */}
              <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/50 border">
                <span className="text-sm font-medium">Test against:</span>
                <div className="flex rounded-md overflow-hidden border">
                  <button
                    className={`px-4 py-1.5 text-sm font-medium transition-colors ${testEnvironment === 'dev' ? 'bg-orange-500 text-white' : 'bg-background text-muted-foreground hover:bg-muted'}`}
                    onClick={() => setTestEnvironment('dev')}
                  >
                    DEV
                  </button>
                  <button
                    className={`px-4 py-1.5 text-sm font-medium transition-colors ${testEnvironment === 'prod' ? 'bg-green-600 text-white' : 'bg-background text-muted-foreground hover:bg-muted'}`}
                    onClick={() => setTestEnvironment('prod')}
                  >
                    LIVE
                  </button>
                </div>
                <span className="text-xs text-muted-foreground">
                  {testEnvironment === 'prod'
                    ? 'Uses FRED_API_KEY_LIVE / FRED_SUBSCRIPTION_KEY_LIVE / FRED_API_URL_LIVE'
                    : 'Uses FRED_API_KEY_DEV / FRED_SUBSCRIPTION_KEY_DEV (or generic fallback)'}
                </span>
              </div>

              {/* Connection Test */}
              <div className="border rounded-lg p-4 space-y-3">
                <h4 className="font-semibold text-sm">Connection</h4>
                <Button
                  size="sm"
                  onClick={() => testConnectionMutation.mutate(testEnvironment)}
                  disabled={testConnectionMutation.isPending}
                >
                  {testConnectionMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Activity className="w-4 h-4 mr-2" />}
                  Test Connection
                </Button>
                {connectionStatus && (
                  <div className={`text-sm p-2 rounded ${connectionStatus.connected ? 'bg-green-50 text-green-700 dark:bg-green-950 dark:text-green-300' : 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300'}`}>
                    {connectionStatus.connected ? '✅ Connection successful' : '❌ Connection failed'}
                  </div>
                )}
              </div>

              {/* Item Sync Test */}
              <div className="border rounded-lg p-4 space-y-3">
                <h4 className="font-semibold text-sm">Item Sync</h4>
                <div className="flex flex-wrap gap-3 items-end">
                  <div>
                    <Label className="text-xs">Limit (1–500)</Label>
                    <Input
                      type="number"
                      min={1}
                      max={500}
                      value={testItemLimit}
                      onChange={(e) => setTestItemLimit(Math.min(500, Math.max(1, parseInt(e.target.value) || 50)))}
                      className="w-24 mt-1"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      id="testItemForceFullSync"
                      checked={testItemForceFullSync}
                      onChange={(e) => setTestItemForceFullSync(e.target.checked)}
                    />
                    <Label htmlFor="testItemForceFullSync" className="text-xs">Force full sync</Label>
                  </div>
                  <Button
                    size="sm"
                    disabled={testItemRunning}
                    onClick={async () => {
                      setTestItemRunning(true);
                      setTestItemResult(null);
                      try {
                        const resp = await fetch('/api/admin/fred/run-test/items', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          credentials: 'include',
                          body: JSON.stringify({ limit: testItemLimit, forceFullSync: testItemForceFullSync, environment: testEnvironment })
                        });
                        const data = await resp.json();
                        setTestItemResult(data);
                      } catch (e: any) {
                        setTestItemResult({ success: false, error: e.message });
                      } finally {
                        setTestItemRunning(false);
                      }
                    }}
                  >
                    {testItemRunning ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Play className="w-4 h-4 mr-2" />}
                    Run Item Test
                  </Button>
                </div>
                {testItemResult && (
                  <div className={`p-3 rounded text-sm space-y-2 ${testItemResult.success ? 'bg-green-50 dark:bg-green-950' : 'bg-red-50 dark:bg-red-950'}`}>
                    {testItemResult.environment && (
                      <span className={`inline-block px-2 py-0.5 rounded text-xs font-semibold ${testItemResult.environment === 'prod' ? 'bg-green-600 text-white' : 'bg-orange-500 text-white'}`}>
                        {testItemResult.environment === 'prod' ? 'LIVE' : 'DEV'}
                      </span>
                    )}
                    {testItemResult.success ? (
                      <>
                        <p><strong>Items processed:</strong> {testItemResult.itemsProcessed} (of {testItemResult.totalAvailable} available) in {testItemResult.durationMs}ms</p>
                        {testItemResult.fieldStats && (
                          <p className="text-xs text-muted-foreground">
                            Field gaps — SOH: {testItemResult.fieldStats.nullSOH}/{testItemResult.fieldStats.total} | RetailPrice: {testItemResult.fieldStats.nullRetailPrice}/{testItemResult.fieldStats.total} | Barcode: {testItemResult.fieldStats.nullBarcode}/{testItemResult.fieldStats.total}
                          </p>
                        )}
                        {testItemResult.sampleItems && testItemResult.sampleItems.length > 0 && (
                          <div className="overflow-x-auto">
                            <table className="text-xs w-full mt-1">
                              <thead>
                                <tr className="border-b">
                                  <th className="text-left py-1 pr-3">ItemId</th>
                                  <th className="text-left py-1 pr-3">Description</th>
                                  <th className="text-left py-1 pr-3">SOH</th>
                                  <th className="text-left py-1 pr-3">RetailPrice</th>
                                  <th className="text-left py-1 pr-3">inActive</th>
                                  <th className="text-left py-1">isActive</th>
                                </tr>
                              </thead>
                              <tbody>
                                {testItemResult.sampleItems.map((item: any, idx: number) => (
                                  <tr key={idx} className="border-b last:border-0">
                                    <td className="py-1 pr-3 font-mono">{item.ItemId}</td>
                                    <td className="py-1 pr-3 truncate max-w-[120px]">{item.Description}</td>
                                    <td className="py-1 pr-3">{item.SOHQuantity ?? '—'}</td>
                                    <td className="py-1 pr-3">{item.RetailPrice ?? '—'}</td>
                                    <td className="py-1 pr-3 font-mono text-xs">{item.inActive === undefined ? '—' : String(item.inActive)}</td>
                                    <td className="py-1 font-mono text-xs">{item.isActive_resolved === undefined ? '—' : (item.isActive_resolved ? <span className="text-green-600">true</span> : <span className="text-red-500">false</span>)}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </>
                    ) : (
                      <p className="text-red-700 dark:text-red-300">❌ {testItemResult.error}</p>
                    )}
                  </div>
                )}
              </div>

              {/* Supplier Items Test */}
              <div className="border rounded-lg p-4 space-y-3">
                <h4 className="font-semibold text-sm">Supplier Items</h4>
                <div className="flex flex-wrap gap-3 items-end">
                  <div>
                    <Label className="text-xs">Limit (1–500)</Label>
                    <Input
                      type="number"
                      min={1}
                      max={500}
                      value={testSupplierLimit}
                      onChange={(e) => setTestSupplierLimit(Math.min(500, Math.max(1, parseInt(e.target.value) || 50)))}
                      className="w-24 mt-1"
                    />
                  </div>
                  <Button
                    size="sm"
                    disabled={testSupplierRunning}
                    onClick={async () => {
                      setTestSupplierRunning(true);
                      setTestSupplierResult(null);
                      try {
                        const resp = await fetch('/api/admin/fred/run-test/supplier-items', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          credentials: 'include',
                          body: JSON.stringify({ limit: testSupplierLimit, environment: testEnvironment })
                        });
                        const data = await resp.json();
                        setTestSupplierResult(data);
                      } catch (e: any) {
                        setTestSupplierResult({ success: false, error: e.message });
                      } finally {
                        setTestSupplierRunning(false);
                      }
                    }}
                  >
                    {testSupplierRunning ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Play className="w-4 h-4 mr-2" />}
                    Run Supplier Test
                  </Button>
                </div>
                {testSupplierResult && (
                  <div className={`p-3 rounded text-sm space-y-2 ${testSupplierResult.success ? 'bg-green-50 dark:bg-green-950' : 'bg-red-50 dark:bg-red-950'}`}>
                    {testSupplierResult.environment && (
                      <span className={`inline-block px-2 py-0.5 rounded text-xs font-semibold ${testSupplierResult.environment === 'prod' ? 'bg-green-600 text-white' : 'bg-orange-500 text-white'}`}>
                        {testSupplierResult.environment === 'prod' ? 'LIVE' : 'DEV'}
                      </span>
                    )}
                    {testSupplierResult.success ? (
                      <>
                        <p><strong>Items processed:</strong> {testSupplierResult.itemsProcessed} (of {testSupplierResult.totalAvailable} available) in {testSupplierResult.durationMs}ms</p>
                        {testSupplierResult.sampleMappings && testSupplierResult.sampleMappings.length > 0 && (
                          <div className="overflow-x-auto">
                            <table className="text-xs w-full mt-1">
                              <thead>
                                <tr className="border-b">
                                  <th className="text-left py-1 pr-3">ItemId</th>
                                  <th className="text-left py-1 pr-3">Reorder #</th>
                                  <th className="text-left py-1">Supplier</th>
                                </tr>
                              </thead>
                              <tbody>
                                {testSupplierResult.sampleMappings.map((m: any, idx: number) => (
                                  <tr key={idx} className="border-b last:border-0">
                                    <td className="py-1 pr-3 font-mono">{m.itemId}</td>
                                    <td className="py-1 pr-3">{m.reorderNumber ?? '—'}</td>
                                    <td className="py-1">{m.supplierName ?? '—'}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </>
                    ) : (
                      <p className="text-red-700 dark:text-red-300">❌ {testSupplierResult.error}</p>
                    )}
                  </div>
                )}
              </div>

              {/* Order Sync Test */}
              <div className="border rounded-lg p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <h4 className="font-semibold text-sm">Order Sync</h4>
                  <span className="text-xs text-muted-foreground">(uses global environment setting — not affected by the toggle above)</span>
                </div>
                <div className="flex gap-3 items-end">
                  <div className="flex-1">
                    <Label className="text-xs">Order ID</Label>
                    <Input
                      placeholder="e.g. 524610"
                      value={testOrderId}
                      onChange={(e) => setTestOrderId(e.target.value)}
                      className="mt-1"
                    />
                  </div>
                  <Button
                    size="sm"
                    disabled={testOrderRunning || !testOrderId}
                    onClick={async () => {
                      setTestOrderRunning(true);
                      setTestOrderResult(null);
                      try {
                        const resp = await fetch(`/api/admin/fred/run-test/order/${testOrderId}`, {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          credentials: 'include'
                        });
                        const data = await resp.json();
                        setTestOrderResult(data);
                      } catch (e: any) {
                        setTestOrderResult({ success: false, error: e.message });
                      } finally {
                        setTestOrderRunning(false);
                      }
                    }}
                  >
                    {testOrderRunning ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Send className="w-4 h-4 mr-2" />}
                    Sync to Fred
                  </Button>
                </div>
                {testOrderResult && (
                  <div className={`p-3 rounded text-sm space-y-2 ${testOrderResult.success ? 'bg-green-50 dark:bg-green-950' : 'bg-red-50 dark:bg-red-950'}`}>
                    <p><strong>Order {testOrderResult.orderId}:</strong> {testOrderResult.success ? '✅ Synced' : `❌ ${testOrderResult.error}`} — {testOrderResult.durationMs}ms</p>
                    {testOrderResult.requestPayload && (
                      <details className="mt-2">
                        <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">Request Payload</summary>
                        <pre className="text-xs mt-1 overflow-auto max-h-48 bg-muted p-2 rounded">{JSON.stringify(testOrderResult.requestPayload, null, 2)}</pre>
                      </details>
                    )}
                    {testOrderResult.fredResponse && (
                      <details className="mt-2">
                        <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">Fred Response</summary>
                        <pre className="text-xs mt-1 overflow-auto max-h-48 bg-muted p-2 rounded">{JSON.stringify(testOrderResult.fredResponse, null, 2)}</pre>
                      </details>
                    )}
                  </div>
                )}
              </div>

              {/* POSSALE Test */}
              <div className="border rounded-lg p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <h4 className="font-semibold text-sm">Test POSSALE</h4>
                  <span className="text-xs text-muted-foreground">(uses global environment setting — read-only, no sync log written)</span>
                </div>
                <p className="text-xs text-muted-foreground">Uses the same Order ID from the field above. Calls the <code className="font-mono bg-muted px-1 rounded">/fred-office/sales/ecommerce/possale</code> endpoint directly and returns the raw HTTP status and Fred response body without modifying any order state.</p>
                <Button
                  size="sm"
                  disabled={testPossaleRunning || !testOrderId}
                  onClick={async () => {
                    setTestPossaleRunning(true);
                    setTestPossaleResult(null);
                    try {
                      const resp = await fetch(`/api/admin/fred/run-test/possale/${testOrderId}`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'include'
                      });
                      const data = await resp.json();
                      setTestPossaleResult(data);
                    } catch (e: any) {
                      setTestPossaleResult({ success: false, error: e.message });
                    } finally {
                      setTestPossaleRunning(false);
                    }
                  }}
                >
                  {testPossaleRunning ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Send className="w-4 h-4 mr-2" />}
                  Test POSSALE
                </Button>
                {testPossaleResult && (
                  <div className={`p-3 rounded text-sm space-y-2 ${testPossaleResult.success ? 'bg-green-50 dark:bg-green-950' : 'bg-red-50 dark:bg-red-950'}`}>
                    <p>
                      <strong>Order {testPossaleResult.orderId}:</strong>{' '}
                      {testPossaleResult.success ? '✅ POSSALE accepted' : `❌ ${testPossaleResult.error}`}
                      {testPossaleResult.httpStatus != null && (
                        <span className="ml-2 font-mono text-xs">HTTP {testPossaleResult.httpStatus}</span>
                      )}
                      {testPossaleResult.durationMs != null && ` — ${testPossaleResult.durationMs}ms`}
                    </p>
                    {testPossaleResult.requestPayload && (
                      <details className="mt-2">
                        <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">Request Payload</summary>
                        <pre className="text-xs mt-1 overflow-auto max-h-48 bg-muted p-2 rounded">{JSON.stringify(testPossaleResult.requestPayload, null, 2)}</pre>
                      </details>
                    )}
                    {testPossaleResult.fredResponse && (
                      <details className="mt-2">
                        <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">Fred Response</summary>
                        <pre className="text-xs mt-1 overflow-auto max-h-48 bg-muted p-2 rounded">{JSON.stringify(testPossaleResult.fredResponse, null, 2)}</pre>
                      </details>
                    )}
                  </div>
                )}
              </div>

              {/* Order Reversal Test */}
              <div className="border rounded-lg p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <h4 className="font-semibold text-sm">Order Reversal</h4>
                  <span className="text-xs text-muted-foreground">(uses global environment setting)</span>
                </div>
                <p className="text-xs text-muted-foreground">Uses the same Order ID from the field above.</p>
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={testReverseRunning || !testOrderId}
                  onClick={async () => {
                    setTestReverseRunning(true);
                    setTestReverseResult(null);
                    try {
                      const resp = await fetch(`/api/admin/fred/run-test/reverse-order/${testOrderId}`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'include'
                      });
                      const data = await resp.json();
                      setTestReverseResult(data);
                    } catch (e: any) {
                      setTestReverseResult({ success: false, error: e.message });
                    } finally {
                      setTestReverseRunning(false);
                    }
                  }}
                >
                  {testReverseRunning ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <RotateCcw className="w-4 h-4 mr-2" />}
                  Reverse in Fred
                </Button>
                {testReverseResult && (
                  <div className={`p-3 rounded text-sm space-y-2 ${testReverseResult.success ? 'bg-green-50 dark:bg-green-950' : 'bg-red-50 dark:bg-red-950'}`}>
                    <p><strong>Order {testOrderId}:</strong> {testReverseResult.success ? '✅ Reversed' : `❌ ${testReverseResult.error}`} — {testReverseResult.durationMs}ms</p>
                    {testReverseResult.fredResponse && (
                      <details className="mt-2">
                        <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">Fred Response</summary>
                        <pre className="text-xs mt-1 overflow-auto max-h-48 bg-muted p-2 rounded">{JSON.stringify(testReverseResult.fredResponse, null, 2)}</pre>
                      </details>
                    )}
                  </div>
                )}
              </div>
            </CardContent>
            </CollapsibleContent>
          </Card>
          </Collapsible>

          {/* Saved SKU Mappings */}
          <Card className="mt-6">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <MapPin className="w-5 h-5" />
                Saved SKU Mappings
              </CardTitle>
              <CardDescription>Search saved manual SKU mappings and see which identifier each uses to match to Fred.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="relative mb-3">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  className="pl-8"
                  placeholder="Search by BC SKU, Fred code, barcode…"
                  value={savedMappingsSearch}
                  onChange={e => setSavedMappingsSearch(e.target.value)}
                />
              </div>
              {debouncedMappingsSearch.length < 2 ? (
                <p className="text-sm text-muted-foreground text-center py-6">Type at least 2 characters to search saved mappings</p>
              ) : savedMappingsLoading ? (
                <div className="flex items-center justify-center py-6 text-muted-foreground text-sm">
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />Searching…
                </div>
              ) : savedMappings.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-6">No saved mappings found</p>
              ) : (
                <div className="overflow-x-auto border rounded-md">
                  <table className="w-full text-sm">
                    <thead className="bg-muted">
                      <tr>
                        <th className="text-left px-3 py-2 font-medium">BC SKU</th>
                        <th className="text-left px-3 py-2 font-medium">BC Product</th>
                        <th className="text-left px-3 py-2 font-medium">Match Identifier</th>
                        <th className="text-left px-3 py-2 font-medium">Type</th>
                        <th className="text-left px-3 py-2 font-medium">Mapped By</th>
                      </tr>
                    </thead>
                    <tbody>
                      {savedMappings.map((m: any, i: number) => {
                        let matchBadge: { label: string; value: string | number } | null = null;
                        if (m.fredHqId != null) {
                          matchBadge = { label: 'HqID', value: m.fredHqId };
                        } else if (m.fredBarcode) {
                          matchBadge = { label: 'Barcode', value: m.fredBarcode };
                        } else if (m.fredItemId != null) {
                          matchBadge = { label: 'Item ID', value: m.fredItemId };
                        }
                        return (
                          <tr key={i} className="border-t">
                            <td className="px-3 py-2 font-mono text-xs">{m.bigcommerceSku}</td>
                            <td className="px-3 py-2 text-xs text-muted-foreground">{m.bcProductName || '—'}</td>
                            <td className="px-3 py-2">
                              {matchBadge ? (
                                <Badge variant="outline" className="text-xs font-mono py-0 h-5">
                                  {matchBadge.label}: {matchBadge.value}
                                </Badge>
                              ) : (
                                <span className="text-muted-foreground text-xs">—</span>
                              )}
                            </td>
                            <td className="px-3 py-2">
                              <Badge variant="secondary" className="text-xs py-0 h-4">{m.mappingType || 'manual'}</Badge>
                            </td>
                            <td className="px-3 py-2 text-xs text-muted-foreground">{m.mappedBy || '—'}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Danger Zone */}
          <Card className="border-destructive/50">
            <CardHeader>
              <CardTitle className="text-destructive flex items-center gap-2">
                <AlertTriangle className="h-5 w-5" />
                Danger Zone
              </CardTitle>
              <CardDescription>
                Irreversible actions that affect all Fred catalogue data
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                <div className="flex items-center justify-between p-4 border border-destructive/30 rounded-lg bg-destructive/5">
                  <div>
                    <p className="font-medium text-sm">Clear Items Only</p>
                    <p className="text-sm text-muted-foreground">
                      Deletes only Fred items and barcodes. Suppliers and SKU mappings are preserved.
                      Use this to re-sync items without losing supplier data.
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setResetItemsOpen(true)}
                    className="ml-4 shrink-0 border-destructive/50 text-destructive hover:bg-destructive/10"
                  >
                    <AlertTriangle className="h-4 w-4 mr-2" />
                    Clear Items Only
                  </Button>
                </div>
                <div className="flex items-center justify-between p-4 border border-destructive/30 rounded-lg bg-destructive/5">
                  <div>
                    <p className="font-medium text-sm">Reset Catalogue Data</p>
                    <p className="text-sm text-muted-foreground">
                      Permanently deletes all Fred items, suppliers, barcodes, stock levels, and SKU mappings.
                      Sync settings and order logs are preserved.
                    </p>
                  </div>
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => setResetCatalogueOpen(true)}
                    className="ml-4 shrink-0"
                  >
                    <AlertTriangle className="h-4 w-4 mr-2" />
                    Reset Catalogue Data
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Clear Items Only Confirmation Dialog */}
          <AlertDialog open={resetItemsOpen} onOpenChange={setResetItemsOpen}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle className="flex items-center gap-2 text-destructive">
                  <AlertTriangle className="h-5 w-5" />
                  Clear Fred Items &amp; Barcodes?
                </AlertDialogTitle>
                <AlertDialogDescription asChild>
                  <div className="space-y-3">
                    <p>This will permanently delete Fred items and barcodes from the database:</p>
                    {catalogueCountsLoading ? (
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Loading row counts...
                      </div>
                    ) : (
                    <ul className="space-y-1 text-sm">
                      <li className="flex items-center gap-2">
                        <span className="font-medium w-36">Fred Items:</span>
                        <span className="font-mono text-destructive">{catalogueCounts?.fredItems?.toLocaleString() ?? '—'} rows</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <span className="font-medium w-36">Fred Item Barcodes:</span>
                        <span className="font-mono text-destructive">{catalogueCounts?.fredItemBarcodes?.toLocaleString() ?? '—'} rows</span>
                      </li>
                    </ul>
                    )}
                    <p className="text-sm font-medium text-green-700 dark:text-green-400">
                      Suppliers, stock levels, SKU mappings, sync settings, and order logs will NOT be affected.
                    </p>
                    <p className="text-sm font-semibold text-destructive">
                      This action is irreversible. Run an item sync from Fred to repopulate.
                    </p>
                  </div>
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={resetItemsMutation.isPending}>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={(e) => {
                    e.preventDefault();
                    resetItemsMutation.mutate();
                  }}
                  disabled={resetItemsMutation.isPending}
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                  {resetItemsMutation.isPending ? (
                    <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Clearing...</>
                  ) : (
                    <>Yes, Clear Items &amp; Barcodes</>
                  )}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          {/* Reset Catalogue Confirmation Dialog */}
          <AlertDialog open={resetCatalogueOpen} onOpenChange={setResetCatalogueOpen}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle className="flex items-center gap-2 text-destructive">
                  <AlertTriangle className="h-5 w-5" />
                  Reset Fred Catalogue Data?
                </AlertDialogTitle>
                <AlertDialogDescription asChild>
                  <div className="space-y-3">
                    <p>This will permanently delete the following data from the database:</p>
                    {catalogueCountsLoading ? (
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Loading row counts...
                      </div>
                    ) : (
                    <ul className="space-y-1 text-sm">
                      <li className="flex items-center gap-2">
                        <span className="font-medium w-36">Fred Items:</span>
                        <span className="font-mono text-destructive">{catalogueCounts?.fredItems?.toLocaleString() ?? '—'} rows</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <span className="font-medium w-36">Fred Suppliers:</span>
                        <span className="font-mono text-destructive">{catalogueCounts?.fredSuppliers?.toLocaleString() ?? '—'} rows</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <span className="font-medium w-36">Fred Item Barcodes:</span>
                        <span className="font-mono text-destructive">{catalogueCounts?.fredItemBarcodes?.toLocaleString() ?? '—'} rows</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <span className="font-medium w-36">Fred Stock Levels:</span>
                        <span className="font-mono text-destructive">{catalogueCounts?.fredStockLevels?.toLocaleString() ?? '—'} rows</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <span className="font-medium w-36">Fred SKU Mappings:</span>
                        <span className="font-mono text-destructive">{catalogueCounts?.fredSkuMappings?.toLocaleString() ?? '—'} rows</span>
                      </li>
                    </ul>
                    )}
                    <p className="text-sm font-medium">
                      Sync settings, sync status records, and order sync logs will NOT be affected.
                    </p>
                    <p className="text-sm font-semibold text-destructive">
                      This action is irreversible. A full re-sync from Fred will be required to repopulate the data.
                    </p>
                  </div>
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={resetCatalogueMutation.isPending}>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={(e) => {
                    e.preventDefault();
                    resetCatalogueMutation.mutate();
                  }}
                  disabled={resetCatalogueMutation.isPending}
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                  {resetCatalogueMutation.isPending ? (
                    <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Resetting...</>
                  ) : (
                    <>Yes, Reset All Catalogue Data</>
                  )}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </TabsContent>

        <TabsContent value="items" className="mt-6">
          {/* Seed Catalogue CSV Upload */}
          <Card className="mb-4">
            <CardHeader>
              <CardTitle className="flex items-center text-base">
                <Upload className="w-4 h-4 mr-2" />
                Seed Catalogue (Fred V6 CSV Export)
              </CardTitle>
              <CardDescription>
                Upload a filtered Fred export (V6 format) to pre-load items beyond the 5,000 API cap.
                RX Prescriptions should be removed from the export before uploading.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-3">
                <label className="cursor-pointer">
                  <input
                    type="file"
                    accept=".csv"
                    className="hidden"
                    onChange={handleSeedCsvUpload}
                    disabled={seedUploadLoading}
                  />
                  <Button variant="outline" asChild disabled={seedUploadLoading}>
                    <span>
                      {seedUploadLoading ? (
                        <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Uploading...</>
                      ) : (
                        <><Upload className="w-4 h-4 mr-2" />Choose CSV File</>
                      )}
                    </span>
                  </Button>
                </label>
                {seedUploadResult && (
                  <div className="text-sm space-y-1">
                    <p className="text-green-600 font-medium">
                      Loaded {seedUploadResult.loaded} of {seedUploadResult.total} rows
                      {seedUploadResult.skipped > 0 && <span className="text-muted-foreground"> ({seedUploadResult.skipped} skipped — blank Item Code)</span>}
                    </p>
                    {seedUploadResult.errors.length > 0 && (
                      <p className="text-orange-600 text-xs">{seedUploadResult.errors.length} parse error(s) — first: {seedUploadResult.errors[0]}</p>
                    )}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Seed Reconciliation Panel */}
          {(seedStats?.total ?? 0) > 0 && (
            <Card className="mb-4">
              <CardHeader>
                <CardTitle className="flex items-center text-base">
                  <Database className="w-4 h-4 mr-2" />
                  Seed Reconciliation
                </CardTitle>
                <CardDescription>
                  Seeds are matched to synced items by HQID (primary) or barcode (secondary). Unresolved seeds have not yet been seen by any API sync.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  <div className="flex items-center gap-4">
                    <div className="flex-1">
                      <div className="flex justify-between text-sm mb-1">
                        <span className="font-medium">{seedStats?.resolved ?? 0} of {seedStats?.total ?? 0} seeds resolved</span>
                        <span className="text-muted-foreground">{seedStats?.unresolved ?? 0} unresolved</span>
                      </div>
                      <div className="w-full bg-muted rounded-full h-2">
                        <div
                          className="bg-green-500 h-2 rounded-full transition-all"
                          style={{ width: `${seedStats?.total ? (seedStats.resolved / seedStats.total) * 100 : 0}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {(seedStats?.unresolved ?? 0) > 0 && unresolvedSeeds?.seeds && (
                    <div>
                      <p className="text-sm font-medium mb-2">Unresolved Seeds (not yet seen by any sync):</p>
                      <div className="border rounded-lg overflow-hidden overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead className="bg-muted">
                            <tr>
                              <th className="px-3 py-2 text-left font-medium">Name</th>
                              <th className="px-3 py-2 text-left font-medium">Code</th>
                              <th className="px-3 py-2 text-left font-medium">HQID</th>
                              <th className="px-3 py-2 text-left font-medium">Barcode</th>
                              <th className="px-3 py-2 text-left font-medium">Price</th>
                              <th className="px-3 py-2 text-left font-medium">Department</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y">
                            {unresolvedSeeds.seeds.map((seed: any) => (
                              <tr key={seed.id} className="hover:bg-muted/50">
                                <td className="px-3 py-2 max-w-[200px] truncate" title={seed.itemName}>{seed.itemName || "-"}</td>
                                <td className="px-3 py-2 font-mono text-xs">{seed.code}</td>
                                <td className="px-3 py-2 font-mono text-xs">{seed.hqId ?? <span className="text-muted-foreground">-</span>}</td>
                                <td className="px-3 py-2 font-mono text-xs">{seed.barcode ?? <span className="text-muted-foreground">-</span>}</td>
                                <td className="px-3 py-2">{seed.retailPrice ? `$${parseFloat(seed.retailPrice).toFixed(2)}` : "-"}</td>
                                <td className="px-3 py-2 text-xs text-muted-foreground">{seed.department || "-"}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      {(seedStats?.unresolved ?? 0) > SEEDS_PER_PAGE && (
                        <div className="flex items-center gap-2 mt-2">
                          <Button size="sm" variant="outline" disabled={seedUnresolvedPage === 0} onClick={() => setSeedUnresolvedPage(p => Math.max(0, p - 1))}>
                            <ChevronLeft className="w-4 h-4" />
                          </Button>
                          <span className="text-sm text-muted-foreground">
                            Page {seedUnresolvedPage + 1} of {Math.ceil((seedStats?.unresolved ?? 0) / SEEDS_PER_PAGE)}
                          </span>
                          <Button size="sm" variant="outline" disabled={(seedUnresolvedPage + 1) * SEEDS_PER_PAGE >= (seedStats?.unresolved ?? 0)} onClick={() => setSeedUnresolvedPage(p => p + 1)}>
                            <ChevronRight className="w-4 h-4" />
                          </Button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <div className="flex justify-between items-center">
                <div>
                  <CardTitle>Fred Items</CardTitle>
                  <CardDescription>Browse and search Fred POS product catalog</CardDescription>
                </div>
                <Button
                  variant="outline"
                  onClick={() => manualSyncMutation.mutate("items")}
                >
                  <RefreshCw className="w-4 h-4 mr-2" />
                  Sync Items
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-3 mb-4">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    className="pl-9"
                    placeholder="Search by code, SKU, barcode, or name..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>
                <Select value={bcFilter} onValueChange={(val: "all" | "in_bc" | "not_in_bc") => { setBcFilter(val); setItemsPage(0); }}>
                  <SelectTrigger className="w-[180px]">
                    <SelectValue placeholder="BC Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Items</SelectItem>
                    <SelectItem value="in_bc">In BigCommerce</SelectItem>
                    <SelectItem value="not_in_bc">Not in BigCommerce</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {itemsLoading ? (
                <div className="text-center py-12">
                  <RefreshCw className="w-8 h-8 mx-auto text-muted-foreground mb-3 animate-spin" />
                  <p className="text-muted-foreground">Loading items...</p>
                </div>
              ) : fredItemsData?.items && fredItemsData.items.length > 0 ? (
                <div className="space-y-4">
                  <div className="flex justify-between items-center">
                    <p className="text-sm text-muted-foreground">
                      Showing {itemsPage * ITEMS_PER_PAGE + 1}-{Math.min((itemsPage + 1) * ITEMS_PER_PAGE, fredItemsData.total)} of {fredItemsData.total} items
                    </p>
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={itemsPage === 0}
                        onClick={() => setItemsPage(p => Math.max(0, p - 1))}
                      >
                        Previous
                      </Button>
                      <span className="text-sm text-muted-foreground px-2">
                        Page {itemsPage + 1} of {totalPages}
                      </span>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={itemsPage >= totalPages - 1}
                        onClick={() => setItemsPage(p => p + 1)}
                      >
                        Next
                      </Button>
                    </div>
                  </div>
                  <div className="border rounded-lg overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-muted text-xs uppercase text-muted-foreground tracking-wider">
                        <tr>
                          <th className="px-4 py-3 font-medium whitespace-nowrap">Item ID</th>
                          <th className="px-4 py-3 font-medium whitespace-nowrap">Code</th>
                          <th className="px-4 py-3 font-medium whitespace-nowrap">HQID</th>
                          <th className="px-4 py-3 font-medium whitespace-nowrap">Barcode(s)</th>
                          <th className="px-4 py-3 font-medium">Name</th>
                          <th className="px-4 py-3 font-medium">Stock</th>
                          <th className="px-4 py-3 font-medium">Price</th>
                          <th className="px-4 py-3 font-medium text-center whitespace-nowrap">In BC</th>
                          <th className="px-4 py-3 font-medium text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {fredItemsData.items.map((item: any) => (
                          <tr key={item.id} className="hover:bg-muted/50 transition-colors group">
                            <td className="px-4 py-2.5">
                              <span className="font-mono text-xs bg-muted text-muted-foreground px-1.5 py-0.5 rounded-md border">{item.itemId}</span>
                            </td>
                            <td className="px-4 py-2.5">
                              <span className="font-mono text-xs bg-muted text-muted-foreground px-1.5 py-0.5 rounded-md border">{item.code || item.sku || "-"}</span>
                            </td>
                            <td className="px-4 py-2.5">
                              {item.hqId ? (
                                <span className="font-mono text-xs bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-400 px-2 py-0.5 rounded-full border border-blue-200 dark:border-blue-800/50">{item.hqId}</span>
                              ) : (
                                <span className="text-muted-foreground/60 text-xs italic">none</span>
                              )}
                            </td>
                            <td className="px-4 py-2.5">
                              <span className="font-mono text-xs bg-muted text-muted-foreground px-1.5 py-0.5 rounded-md border">{item.barcode || "-"}</span>
                            </td>
                            <td className="px-4 py-2.5 max-w-[280px]">
                              <div className="truncate font-medium text-foreground" title={item.itemName}>{item.itemName}</div>
                            </td>
                            <td className="px-4 py-2.5">
                              {item.stockOnHand && item.stockOnHand !== "0" ? (
                                <Badge className={parseFloat(item.stockOnHand) > 10 ? "bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/20 border-emerald-500/20 shadow-none" : "bg-amber-500/10 text-amber-600 hover:bg-amber-500/20 border-amber-500/20 shadow-none"}>
                                  {item.stockOnHand}
                                </Badge>
                              ) : (
                                <Badge variant="outline" className="text-muted-foreground/70 border-muted-foreground/20 shadow-none">0</Badge>
                              )}
                            </td>
                            <td className="px-4 py-2.5 whitespace-nowrap">
                              ${item.retailPrice || "0.00"}
                            </td>
                            <td className="px-4 py-2.5 text-center">
                              {item.inBigCommerce ? (
                                <Badge className="bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/20 border-emerald-500/20 shadow-none px-2">Yes</Badge>
                              ) : (
                                <Badge variant="outline" className="text-muted-foreground/60 border-muted-foreground/20 shadow-none px-2">No</Badge>
                              )}
                            </td>
                            <td className="px-4 py-2.5 text-right">
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-foreground">
                                    <MoreVertical className="w-4 h-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuItem 
                                    disabled={refreshingItemId === item.itemId}
                                    onSelect={(e) => {
                                      e.preventDefault();
                                      setRefreshingItemId(item.itemId);
                                      refreshItemMutation.mutate(item.itemId);
                                    }}
                                  >
                                    {refreshingItemId === item.itemId ? (
                                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                    ) : (
                                      <RefreshCw className="w-4 h-4 mr-2" />
                                    )}
                                    Refresh from Fred
                                  </DropdownMenuItem>
                                  <DropdownMenuItem onSelect={() => {
                                    setEditingItem(item);
                                    setEditItemForm({ hqId: item.hqId?.toString() ?? "", barcode: item.barcode ?? "" });
                                    setNewBarcodeInput("");
                                  }}>
                                    <Edit3 className="w-4 h-4 mr-2" />
                                    Edit Identifiers
                                  </DropdownMenuItem>
                                  <DropdownMenuItem onSelect={async () => {
                                    const bcSku = prompt(`Enter BigCommerce SKU to map to Fred item "${item.itemName}" (current SKU: ${item.sku}):`);
                                    if (bcSku) {
                                      try {
                                        await createSkuMappingMutation.mutateAsync({
                                          bigcommerceSku: bcSku,
                                          fredItemId: String(item.itemId),
                                          fredBarcode: item.barcode || undefined,
                                          fredHqId: item.hqId || undefined
                                        });
                                        queryClient.invalidateQueries({ queryKey: ["/api/admin/fred/items"] });
                                      } catch (err) {
                                        console.error('Map SKU error:', err);
                                      }
                                    }
                                  }}>
                                    <MapPin className="w-4 h-4 mr-2" />
                                    Map to BC SKU
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {totalPages > 1 && (
                    <div className="flex justify-center items-center gap-2 pt-2">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={itemsPage === 0}
                        onClick={() => setItemsPage(0)}
                      >
                        First
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={itemsPage === 0}
                        onClick={() => setItemsPage(p => Math.max(0, p - 1))}
                      >
                        Previous
                      </Button>
                      <span className="text-sm text-muted-foreground px-3">
                        Page {itemsPage + 1} of {totalPages}
                      </span>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={itemsPage >= totalPages - 1}
                        onClick={() => setItemsPage(p => p + 1)}
                      >
                        Next
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={itemsPage >= totalPages - 1}
                        onClick={() => setItemsPage(totalPages - 1)}
                      >
                        Last
                      </Button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-center py-12">
                  <Package className="w-12 h-12 mx-auto text-muted-foreground mb-3" />
                  <p className="text-muted-foreground">
                    {searchQuery ? "No items found matching your search" : "No items synced yet"}
                  </p>
                  {!searchQuery && (
                    <Button
                      className="mt-4"
                      onClick={() => manualSyncMutation.mutate("items")}
                    >
                      Sync Items Now
                    </Button>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="manual-review" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle>Manual Review Queue</CardTitle>
              <CardDescription>
                Orders requiring manual SKU mapping before Fred POS sync
              </CardDescription>
            </CardHeader>
            <CardContent>
              {manualReviewQueue && manualReviewQueue.length > 0 ? (
                <div className="space-y-4">
                  {manualReviewQueue.map((item: ManualReviewItem) => (
                    <div key={item.id} className="border rounded-lg p-4">
                      <div className="space-y-4">
                        <div className="flex justify-between items-start">
                          <div className="space-y-2">
                            <div className="flex items-center gap-2">
                              <h4 className="font-semibold">Order #{item.bigcommerceOrderId}</h4>
                              <Badge variant="outline">{item.orderStatus}</Badge>
                              {item.priority > 5 && (
                                <Badge variant="destructive">High Priority</Badge>
                              )}
                            </div>
                            <p className="text-sm text-muted-foreground">
                              Customer: {item.customerName} | Total: ${item.orderTotal}
                            </p>
                            <p className="text-sm text-muted-foreground">
                              Date: {new Date(item.orderDate).toLocaleDateString('en-GB')}
                            </p>
                          </div>
                          
                          <div className="hidden sm:flex gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => resolveReviewMutation.mutate({ id: item.id, action: "resolve_and_retry" })}
                              disabled={resolveReviewMutation.isPending}
                            >
                              {resolveReviewMutation.isPending ? (
                                <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                              ) : (
                                <RefreshCw className="w-3 h-3 mr-1" />
                              )}
                              Sync Now
                            </Button>
                            <Button
                              size="sm"
                              variant="destructive"
                              onClick={() => resolveReviewMutation.mutate({ id: item.id, action: "skip" })}
                            >
                              Skip Order
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => resolveReviewMutation.mutate({ id: item.id, action: "reset" })}
                              disabled={resolveReviewMutation.isPending}
                            >
                              <RotateCcw className="w-3 h-3 mr-1" />
                              Reset
                            </Button>
                          </div>

                          <div className="sm:hidden">
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button size="sm" variant="outline" className="h-8 w-8 p-0">
                                  <MoreVertical className="w-4 h-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem onClick={() => resolveReviewMutation.mutate({ id: item.id, action: "resolve_and_retry" })} disabled={resolveReviewMutation.isPending}>
                                  <RefreshCw className="w-4 h-4 mr-2" />
                                  Sync Now
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => resolveReviewMutation.mutate({ id: item.id, action: "skip" })} className="text-destructive focus:text-destructive">
                                  Skip Order
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem onClick={() => resolveReviewMutation.mutate({ id: item.id, action: "reset" })} disabled={resolveReviewMutation.isPending}>
                                  <RotateCcw className="w-4 h-4 mr-2" />
                                  Reset (remove from queue)
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                        </div>
                        
                        {item.unmappedSkus && item.unmappedSkus.length > 0 && (
                          <div className="border-t pt-4">
                            <p className="text-sm font-semibold mb-3">SKU Mapping Required:</p>
                            <div className="space-y-3">
                              {item.unmappedSkus.map((sku: any, skuIndex: number) => (
                                <div key={skuIndex} className="bg-muted p-3 rounded space-y-2">
                                  <div className="flex justify-between items-start">
                                    <div>
                                      <div className="font-medium">
                                        SKU: <span className="font-mono text-primary">{sku.sku}</span>
                                      </div>
                                      <div className="text-sm text-muted-foreground mt-1">
                                        Product: {sku.productName}
                                      </div>
                                      <div className="text-sm text-muted-foreground">
                                        Quantity: {sku.quantity} | Price: ${sku.price}
                                      </div>
                                      {(sku.bcUpc || sku.bcGtin) && (
                                        <div className="text-xs text-muted-foreground mt-1 font-mono">
                                          {sku.bcUpc && <span className="mr-3">BC UPC: {sku.bcUpc}</span>}
                                          {sku.bcGtin && <span>BC GTIN: {sku.bcGtin}</span>}
                                        </div>
                                      )}
                                    </div>
                                    <div className="flex gap-2">
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={() => openSkuModal(sku.sku, item.id)}
                                      >
                                        <MapPin className="w-4 h-4 mr-1" />
                                        Manual Map
                                      </Button>
                                    </div>
                                  </div>
                                  {/* Auto-match suggestions */}
                                  {sku.suggestions && sku.suggestions.length > 0 && (
                                    <div className="border-t border-muted-foreground/20 pt-2">
                                      <p className="text-xs font-medium text-muted-foreground mb-1">Suggested matches:</p>
                                      <div className="space-y-1">
                                        {sku.suggestions.map((s: any, si: number) => (
                                          <div key={si} className="flex items-center justify-between bg-background rounded px-2 py-1 text-xs border">
                                            <div>
                                              <span className="font-medium">{s.fredItemName || `Fred #${s.fredItemId}`}</span>
                                              <span className="mx-2 text-muted-foreground">·</span>
                                              <Badge variant="outline" className="text-xs py-0 h-4">
                                                {s.matchMethod === 'upc' ? 'UPC barcode' :
                                                 s.matchMethod === 'gtin' ? 'GTIN barcode' :
                                                 s.matchMethod === 'direct_sku' ? 'SKU match' :
                                                 s.matchMethod === 'barcode' ? 'Name search' : s.matchMethod}
                                              </Badge>
                                              <span className="ml-2 text-muted-foreground">{Math.round(s.confidence * 100)}% confidence</span>
                                              {s.fredBarcode && <span className="ml-2 font-mono text-muted-foreground">{s.fredBarcode}</span>}
                                            </div>
                                            <Button
                                              size="sm"
                                              variant="default"
                                              className="h-6 px-2 text-xs"
                                              onClick={async () => {
                                                await createSkuMappingMutation.mutateAsync({
                                                  bigcommerceSku: sku.sku,
                                                  fredItemId: String(s.fredItemId),
                                                  fredBarcode: s.fredBarcode,
                                                  fredHqId: s.fredHqId
                                                });
                                              }}
                                              disabled={createSkuMappingMutation.isPending}
                                            >
                                              Accept
                                            </Button>
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                            
                            <div className="mt-4 flex gap-2">
                              <Button
                                variant="default"
                                onClick={() => openSkuModalForAll(item.unmappedSkus.map((s: any) => s.sku), item.id)}
                              >
                                <Edit3 className="w-4 h-4 mr-1" />
                                Map All & Retry Sync
                              </Button>

                              <Button
                                variant="secondary"
                                onClick={() => resolveReviewMutation.mutate({ id: item.id, action: "resolve_and_retry" })}
                                disabled={resolveReviewMutation.isPending}
                              >
                                <RefreshCw className="w-4 h-4 mr-1" />
                                Resolve & Retry Sync
                              </Button>
                              
                              <Button
                                variant="outline"
                                onClick={() => {
                                  setActiveTab("items");
                                }}
                              >
                                <Search className="w-4 h-4 mr-1" />
                                Browse Fred Items
                              </Button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-12">
                  <CheckCircle2 className="w-12 h-12 mx-auto text-green-500 mb-3" />
                  <p className="text-muted-foreground">No items pending review</p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="orders" className="mt-6">
          <OrdersForFredSync />
        </TabsContent>

        <TabsContent value="stock" className="mt-6">
          <FredStockMonitor />
        </TabsContent>

        <TabsContent value="logs" className="mt-6">
          <FredSyncLogs />
        </TabsContent>

      </Tabs>

      {/* Suppliers Modal */}
      <Dialog open={suppliersModalOpen} onOpenChange={open => { setSuppliersModalOpen(open); if (!open) setSupplierSearch(""); }}>
        <DialogContent className="sm:max-w-4xl max-h-[85vh] overflow-hidden flex flex-col">
          <DialogHeader>
            <DialogTitle>Suppliers</DialogTitle>
            <DialogDescription>All suppliers synced from Fred POS</DialogDescription>
          </DialogHeader>
          <SuppliersModalContent supplierSearch={supplierSearch} setSupplierSearch={setSupplierSearch} />
        </DialogContent>
      </Dialog>

      {/* Edit Fred Item Identifiers Dialog */}
      <Dialog open={!!editingItem} onOpenChange={open => { if (!open) setEditingItem(null); }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit Identifiers — {editingItem?.itemName}</DialogTitle>
            <DialogDescription>
              Update the AppCat HQID and primary barcode for this Fred item. These are used to match BC orders.
            </DialogDescription>
          </DialogHeader>
          {editingItem && (
            <div className="space-y-4 pt-2">
              <div className="space-y-1">
                <label className="text-sm font-medium">Fred Item ID (read-only)</label>
                <Input value={editingItem.itemId} disabled />
              </div>
              <div className="space-y-1">
                <label className="text-sm font-medium">AppCat HQID</label>
                <Input
                  value={editItemForm.hqId}
                  onChange={e => setEditItemForm(f => ({ ...f, hqId: e.target.value }))}
                  placeholder="e.g. 123456"
                />
                <p className="text-xs text-muted-foreground">Fred's primary key for cross-store identification</p>
              </div>
              <div className="space-y-1">
                <label className="text-sm font-medium">Primary Barcode</label>
                <Input
                  value={editItemForm.barcode}
                  onChange={e => setEditItemForm(f => ({ ...f, barcode: e.target.value }))}
                  placeholder="e.g. 9300607123456"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" onClick={() => setEditingItem(null)}>Cancel</Button>
                <Button
                  onClick={() => updateFredItemMutation.mutate({
                    itemId: editingItem.itemId,
                    hqId: editItemForm.hqId,
                    barcode: editItemForm.barcode
                  })}
                  disabled={updateFredItemMutation.isPending}
                >
                  {updateFredItemMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
                  Save Changes
                </Button>
              </div>
              <div className="border-t pt-4 space-y-2">
                <p className="text-sm font-medium">Additional Barcodes</p>
                <p className="text-xs text-muted-foreground">Add secondary barcodes so this item can be matched by any of its barcodes.</p>
                <BarcodesForItem
                  itemId={editingItem.itemId}
                  onDeactivate={(barcode) => deactivateBarcodeMutation.mutate({ itemId: editingItem.itemId, barcode })}
                  isPending={deactivateBarcodeMutation.isPending}
                />
                <div className="flex gap-2 pt-1">
                  <Input
                    value={newBarcodeInput}
                    onChange={e => setNewBarcodeInput(e.target.value)}
                    placeholder="Add barcode..."
                    className="flex-1"
                    onKeyDown={e => {
                      if (e.key === 'Enter' && newBarcodeInput.trim()) {
                        addBarcodeMutation.mutate({ itemId: editingItem.itemId, barcode: newBarcodeInput.trim() });
                      }
                    }}
                  />
                  <Button
                    size="sm"
                    onClick={() => { if (newBarcodeInput.trim()) addBarcodeMutation.mutate({ itemId: editingItem.itemId, barcode: newBarcodeInput.trim() }); }}
                    disabled={!newBarcodeInput.trim() || addBarcodeMutation.isPending}
                  >
                    Add
                  </Button>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <FredItemSearchModal
        open={skuMappingModal.open}
        onClose={() => setSkuMappingModal(prev => ({ ...prev, open: false }))}
        bcSku={skuMappingModal.bcSku}
        onMapped={handleSkuMapped}
      />
    </div>
  );
}

function BarcodesForItem({ itemId, onDeactivate, isPending }: { itemId: number; onDeactivate: (barcode: string) => void; isPending: boolean }) {
  const { data: barcodes = [], isLoading } = useQuery<any[]>({
    queryKey: ["/api/admin/fred/items/barcodes", itemId],
    queryFn: async () => {
      const res = await fetch(`/api/admin/fred/items/${itemId}/barcodes`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch barcodes");
      return res.json();
    }
  });

  if (isLoading) return <p className="text-xs text-muted-foreground">Loading barcodes...</p>;
  if (!barcodes.length) return <p className="text-xs text-muted-foreground italic">No additional barcodes stored yet.</p>;

  return (
    <div className="space-y-1">
      {barcodes.map((b: any) => (
        <div key={b.id} className="flex items-center justify-between bg-muted/50 rounded px-2 py-1 text-sm">
          <span className="font-mono">{b.barcode}</span>
          <div className="flex items-center gap-2">
            {b.isPrimary && <Badge variant="secondary" className="text-xs">Primary</Badge>}
            {!b.isActive && <Badge variant="outline" className="text-xs text-muted-foreground">Inactive</Badge>}
            {b.isActive && !b.isPrimary && (
              <Button size="sm" variant="ghost" className="h-6 px-2 text-xs text-red-500 hover:text-red-600" onClick={() => onDeactivate(b.barcode)} disabled={isPending}>
                Remove
              </Button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

function SuppliersModalContent({ supplierSearch, setSupplierSearch }: { supplierSearch: string; setSupplierSearch: (v: string) => void }) {
  const { data: suppliers, isLoading } = useQuery({
    queryKey: ["/api/admin/fred/suppliers"],
    queryFn: async () => {
      const response = await fetch("/api/admin/fred/suppliers", { credentials: "include" });
      if (!response.ok) throw new Error("Failed to fetch suppliers");
      return response.json();
    }
  });

  const filtered = (suppliers ?? []).filter((s: any) => {
    const q = supplierSearch.toLowerCase();
    if (!q) return true;
    return [s.name, s.code, s.email, s.city].filter(Boolean).some((f: string) => f.toLowerCase().includes(q));
  });

  const formatAddress = (s: any) => {
    const parts = [s.city, s.state].filter(Boolean);
    return parts.length ? parts.join(", ") : "—";
  };

  return (
    <div className="flex flex-col gap-3 overflow-hidden">
      <div className="relative">
        <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Search by name, code, email, city…"
          value={supplierSearch}
          onChange={e => setSupplierSearch(e.target.value)}
          className="pl-8"
        />
      </div>
      <p className="text-xs text-muted-foreground">Showing {filtered.length} of {suppliers?.length ?? 0} suppliers</p>
      <div className="overflow-auto flex-1">
        {isLoading ? (
          <div className="text-center py-8">Loading suppliers...</div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">No suppliers found</div>
        ) : (
          <table className="w-full min-w-max text-sm">
            <thead className="border-b sticky top-0 bg-background">
              <tr>
                <th className="px-4 py-2 text-left font-medium whitespace-nowrap">Name</th>
                <th className="px-4 py-2 text-left font-medium whitespace-nowrap">Code</th>
                <th className="px-4 py-2 text-left font-medium whitespace-nowrap">ABN</th>
                <th className="px-4 py-2 text-left font-medium whitespace-nowrap">Address</th>
                <th className="px-4 py-2 text-left font-medium whitespace-nowrap">Phone</th>
                <th className="px-4 py-2 text-left font-medium whitespace-nowrap">Email</th>
                <th className="px-4 py-2 text-left font-medium whitespace-nowrap">Active</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {filtered.map((s: any) => (
                <tr key={s.id} className="hover:bg-muted/50">
                  <td className="px-4 py-2 font-medium">{s.name || "—"}</td>
                  <td className="px-4 py-2 font-mono">{s.code || "—"}</td>
                  <td className="px-4 py-2">{s.abn || "—"}</td>
                  <td className="px-4 py-2 whitespace-nowrap">{formatAddress(s)}</td>
                  <td className="px-4 py-2 whitespace-nowrap">{s.phoneNumber || "—"}</td>
                  <td className="px-4 py-2">{s.email || "—"}</td>
                  <td className="px-4 py-2">
                    <Badge variant={s.isActive ? "default" : "secondary"}>
                      {s.isActive ? "Active" : "Inactive"}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

// Orders for Fred Sync Component
const PAGE_SIZE = 100;

interface BulkImportOrderRow {
  rawInput: string;
  parsedId: string;
  bcStatus: string | null;
  alreadySynced: boolean;
  willSend: boolean;
  skipReason: string | null;
}

function BulkOrderImportModal({ open, onClose, onComplete }: { open: boolean; onClose: () => void; onComplete: () => void }) {
  const { toast } = useToast();
  const [step, setStep] = useState<'input' | 'results' | 'sending' | 'done'>('input');
  const [rawText, setRawText] = useState('');
  const [validating, setValidating] = useState(false);
  const [rows, setRows] = useState<BulkImportOrderRow[]>([]);
  const [sendResults, setSendResults] = useState<{ succeeded: number; failed: number; results: Array<{ orderId: string; success: boolean; error?: string; fredTransactionNumber?: string }> } | null>(null);

  function resetModal() {
    setStep('input');
    setRawText('');
    setValidating(false);
    setRows([]);
    setSendResults(null);
  }

  function handleClose() {
    resetModal();
    onClose();
  }

  async function handleValidate() {
    const lines = rawText.split('\n').map(l => l.trim()).filter(Boolean);
    if (lines.length === 0) {
      toast({ title: 'No input', description: 'Please paste at least one order number.', variant: 'destructive' });
      return;
    }
    setValidating(true);
    try {
      const res = await fetch('/api/admin/fred/bulk-import/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ lines })
      });
      if (!res.ok) throw new Error((await res.json()).error || 'Validation failed');
      const data = await res.json();
      setRows(data.results);
      setStep('results');
    } catch (err) {
      toast({ title: 'Validation Error', description: err instanceof Error ? err.message : String(err), variant: 'destructive' });
    } finally {
      setValidating(false);
    }
  }

  async function handleSend() {
    const toSend = rows.filter(r => r.willSend).map(r => r.parsedId);
    if (toSend.length === 0) return;
    setStep('sending');
    try {
      const res = await fetch('/api/admin/fred/bulk-import/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ orderIds: toSend })
      });
      if (!res.ok) throw new Error((await res.json()).error || 'Send failed');
      const data = await res.json();
      setSendResults(data);
      setStep('done');
      onComplete();
    } catch (err) {
      toast({ title: 'Send Error', description: err instanceof Error ? err.message : String(err), variant: 'destructive' });
      setStep('results');
    }
  }

  const willSendCount = rows.filter(r => r.willSend).length;
  const willSkipCount = rows.filter(r => !r.willSend).length;

  return (
    <Dialog open={open} onOpenChange={v => { if (!v) handleClose(); }}>
      <DialogContent className="max-w-3xl max-h-[85vh] flex flex-col gap-0">
        <DialogHeader className="pb-3">
          <DialogTitle>Bulk Import Orders to Fred</DialogTitle>
          <DialogDescription>
            Paste order numbers (one per line). Mixed formats like "Big#234939" or "BC-234939" will be cleaned automatically.
          </DialogDescription>
        </DialogHeader>

        {step === 'input' && (
          <div className="flex flex-col gap-4 flex-1">
            <textarea
              className="w-full min-h-[220px] border rounded-md p-3 text-sm font-mono resize-y bg-background"
              placeholder={"234939\nBig#567890\nBC-111222\n..."}
              value={rawText}
              onChange={e => setRawText(e.target.value)}
              autoFocus
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={handleClose}>Cancel</Button>
              <Button onClick={handleValidate} disabled={validating || !rawText.trim()}>
                {validating ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Validating…</> : 'Validate'}
              </Button>
            </div>
          </div>
        )}

        {step === 'results' && (
          <div className="flex flex-col gap-3 flex-1 overflow-hidden">
            <div className="flex items-center gap-4 text-sm text-muted-foreground">
              <span className="text-emerald-600 font-medium">{willSendCount} will be sent</span>
              <span>·</span>
              <span className="text-amber-600 font-medium">{willSkipCount} will be skipped</span>
            </div>
            <div className="overflow-y-auto flex-1 border rounded-md">
              <table className="w-full text-sm">
                <thead className="bg-muted sticky top-0">
                  <tr>
                    <th className="text-left px-3 py-2 font-medium">Input</th>
                    <th className="text-left px-3 py-2 font-medium">Order ID</th>
                    <th className="text-left px-3 py-2 font-medium">BC Status</th>
                    <th className="text-left px-3 py-2 font-medium">Synced?</th>
                    <th className="text-left px-3 py-2 font-medium">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, i) => (
                    <tr
                      key={i}
                      className={`border-t ${row.willSend ? 'bg-emerald-50/40 dark:bg-emerald-950/20' : 'bg-amber-50/40 dark:bg-amber-950/20'}`}
                    >
                      <td className="px-3 py-2 font-mono text-xs text-muted-foreground">{row.rawInput}</td>
                      <td className="px-3 py-2 font-mono text-xs font-medium">#{row.parsedId}</td>
                      <td className="px-3 py-2 text-xs">{row.bcStatus ?? <span className="text-muted-foreground">—</span>}</td>
                      <td className="px-3 py-2 text-xs">
                        {row.alreadySynced
                          ? <span className="text-emerald-600 flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" />Yes</span>
                          : <span className="text-muted-foreground">No</span>}
                      </td>
                      <td className="px-3 py-2 text-xs">
                        {row.willSend
                          ? <Badge className="bg-emerald-500/10 text-emerald-700 border-emerald-500/20 shadow-none">Will send</Badge>
                          : <span className="text-amber-700 font-medium">{row.skipReason}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex justify-between items-center pt-1 border-t">
              <Button variant="outline" size="sm" onClick={() => setStep('input')}>
                <ChevronLeft className="w-3.5 h-3.5 mr-1" />Back
              </Button>
              <div className="flex gap-2">
                <Button variant="outline" onClick={handleClose}>Cancel</Button>
                <Button
                  onClick={handleSend}
                  disabled={willSendCount === 0}
                >
                  <Send className="w-4 h-4 mr-2" />
                  Send {willSendCount} order{willSendCount !== 1 ? 's' : ''}
                </Button>
              </div>
            </div>
          </div>
        )}

        {step === 'sending' && (
          <div className="flex flex-col items-center justify-center gap-4 py-12">
            <Loader2 className="w-10 h-10 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">Sending {willSendCount} orders to Fred POS…</p>
          </div>
        )}

        {step === 'done' && sendResults && (
          <div className="flex flex-col gap-4 flex-1 overflow-hidden">
            <div className="flex items-center gap-4 text-sm">
              <span className="text-emerald-600 font-medium flex items-center gap-1">
                <CheckCircle2 className="w-4 h-4" />{sendResults.succeeded} succeeded
              </span>
              {sendResults.failed > 0 && (
                <>
                  <span>·</span>
                  <span className="text-red-600 font-medium flex items-center gap-1">
                    <XCircle className="w-4 h-4" />{sendResults.failed} failed
                  </span>
                </>
              )}
            </div>
            {sendResults.failed > 0 && (
              <div className="overflow-y-auto flex-1 border rounded-md">
                <table className="w-full text-sm">
                  <thead className="bg-muted sticky top-0">
                    <tr>
                      <th className="text-left px-3 py-2 font-medium">Order ID</th>
                      <th className="text-left px-3 py-2 font-medium">Result</th>
                      <th className="text-left px-3 py-2 font-medium">Detail</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sendResults.results.map((r, i) => (
                      <tr key={i} className={`border-t ${r.success ? '' : 'bg-red-50/40 dark:bg-red-950/20'}`}>
                        <td className="px-3 py-2 font-mono text-xs">#{r.orderId}</td>
                        <td className="px-3 py-2 text-xs">
                          {r.success
                            ? <Badge className="bg-emerald-500/10 text-emerald-700 border-emerald-500/20 shadow-none">Sent</Badge>
                            : <Badge className="bg-red-500/10 text-red-700 border-red-500/20 shadow-none">Failed</Badge>}
                        </td>
                        <td className="px-3 py-2 text-xs text-muted-foreground">
                          {r.success ? (r.fredTransactionNumber ? `Txn #${r.fredTransactionNumber}` : 'Success') : (r.error || 'Unknown error')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="flex justify-end pt-1 border-t">
              <Button onClick={handleClose}>Close</Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function OrdersForFredSync() {
  const [selectedOrders, setSelectedOrders] = useState<string[]>([]);
  const [selectAllAcrossPages, setSelectAllAcrossPages] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [orderSearch, setOrderSearch] = useState<string>("");
  const [page, setPage] = useState(0);
  const [quickSyncOrderId, setQuickSyncOrderId] = useState("");
  const [payloadPreview, setPayloadPreview] = useState<{ orderId: string; payload: any } | null>(null);
  const [reverseConfirmOrderId, setReverseConfirmOrderId] = useState<string | null>(null);
  const [reverseConfirmTxn, setReverseConfirmTxn] = useState<string | null>(null);
  const [expandedOrders, setExpandedOrders] = useState<Set<string>>(new Set());
  const { toast } = useToast();
  const [bulkImportOpen, setBulkImportOpen] = useState(false);

  useEffect(() => {
    setPage(0);
    setSelectedOrders([]);
    setSelectAllAcrossPages(false);
  }, [statusFilter, orderSearch]);

  const { data: ordersData, isLoading, refetch } = useQuery({
    queryKey: ["/api/admin/fred/eligible-orders", statusFilter, page, orderSearch],
    queryFn: async () => {
      const searchTerm = orderSearch.trim();
      const params = new URLSearchParams();
      if (searchTerm) {
        params.set("search", searchTerm);
      } else {
        params.set("limit", String(PAGE_SIZE));
        params.set("offset", String(page * PAGE_SIZE));
      }
      if (statusFilter !== "all") {
        params.append("status", statusFilter);
      }
      const response = await fetch(`/api/admin/fred/eligible-orders?${params}`);
      if (!response.ok) throw new Error("Failed to fetch orders");
      return response.json();
    }
  });

  const showSyncToasts = (data: any) => {
    const { synced, failed, skipped, errors } = data.results;
    if (synced > 0) {
      toast({
        title: synced === 1 ? "Order Synced" : "Bulk Sync Complete",
        description: `${synced} order(s) successfully sent to Fred POS${failed > 0 ? ` · ${failed} failed` : ""}`
      });
    }
    if (skipped > 0) {
      const skippedErr = (errors as Array<{ orderId: string; error: string }>)
        ?.find(e => e.error.toLowerCase().includes("unmapped") || e.error.toLowerCase().includes("manual"));
      toast({
        title: "Manual Review Required",
        description: skippedErr
          ? `${skippedErr.error} — check the Manual Review tab`
          : `${skipped} order(s) queued for manual SKU review`
      });
    }
    if (failed > 0) {
      const failedErr = (errors as Array<{ orderId: string; error: string }>)
        ?.find(e => !e.error.toLowerCase().includes("unmapped"));
      toast({
        title: "Sync Failed",
        description: failedErr?.error || `${failed} order(s) failed to sync`,
        variant: "destructive"
      });
    }
    if (synced === 0 && skipped === 0 && failed === 0) {
      toast({ title: "Nothing to sync", description: "No orders were processed" });
    }
  };

  const bulkSyncMutation = useMutation({
    mutationFn: async (orderIds: string[]) => {
      const response = await fetch("/api/admin/fred/bulk-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderIds })
      });
      if (!response.ok) throw new Error("Bulk sync failed");
      return response.json();
    },
    onSuccess: (data) => {
      showSyncToasts(data);
      setSelectedOrders([]);
      setSelectAllAcrossPages(false);
      refetch();
    },
    onError: (error: Error) => {
      toast({
        title: "Bulk Sync Failed",
        description: error.message,
        variant: "destructive"
      });
    }
  });

  const quickSyncMutation = useMutation({
    mutationFn: async (orderId: string) => {
      const response = await fetch("/api/admin/fred/bulk-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderIds: [orderId] })
      });
      if (!response.ok) throw new Error("Sync failed");
      return response.json();
    },
    onSuccess: (data) => {
      showSyncToasts(data);
      setQuickSyncOrderId("");
      refetch();
    },
    onError: (error: Error) => {
      toast({
        title: "Sync Failed",
        description: error.message,
        variant: "destructive"
      });
    }
  });

  const reverseMutation = useMutation({
    mutationFn: async (orderId: string) =>
      apiRequest("POST", `/api/admin/fred/reverse-order/${orderId}`),
    onSuccess: (_data, orderId) => {
      toast({
        title: "Sale Reversed",
        description: `Fred POS sale for order #${orderId} has been reversed successfully.`
      });
      setReverseConfirmOrderId(null);
      setReverseConfirmTxn(null);
      refetch();
    },
    onError: (error: Error) => {
      toast({
        title: "Reversal Failed",
        description: error.message,
        variant: "destructive"
      });
      setReverseConfirmOrderId(null);
      setReverseConfirmTxn(null);
    }
  });

  const fetchPayload = async (orderId: string, testMode: boolean = false) => {
    try {
      const url = testMode 
        ? `/api/admin/fred/order-payload/${orderId}?testMode=true`
        : `/api/admin/fred/order-payload/${orderId}`;
      const response = await fetch(url);
      if (!response.ok) throw new Error("Failed to fetch payload");
      const result = await response.json();
      if (result.payload) {
        setPayloadPreview({ orderId, payload: result.payload });
        if (result.unmappedSkus && result.unmappedSkus.length > 0 && testMode) {
          toast({
            title: "Test Mode Active",
            description: `Showing mock payload. ${result.unmappedSkus.length} SKUs are unmapped.`,
            variant: "default"
          });
        }
      } else {
        toast({
          title: "Payload Error",
          description: result.error || "Failed to generate payload",
          variant: "destructive"
        });
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to fetch Fred payload",
        variant: "destructive"
      });
    }
  };

  const copyPayload = () => {
    if (payloadPreview?.payload) {
      navigator.clipboard.writeText(JSON.stringify(payloadPreview.payload, null, 2));
      toast({
        title: "Copied!",
        description: "Fred payload copied to clipboard"
      });
    }
  };

  const handleSelectAll = () => {
    if (selectedOrders.length === ordersData?.orders.length) {
      setSelectedOrders([]);
      setSelectAllAcrossPages(false);
    } else {
      setSelectedOrders(ordersData?.orders.map((o: any) => o.bigcommerceOrderId) || []);
      setSelectAllAcrossPages(false);
    }
  };

  const handleToggleOrder = (orderId: string) => {
    setSelectAllAcrossPages(false);
    setSelectedOrders(prev => 
      prev.includes(orderId) 
        ? prev.filter(id => id !== orderId)
        : [...prev, orderId]
    );
  };

  const handleSelectAllAcrossPages = async () => {
    try {
      const params = new URLSearchParams({ limit: "9999" });
      if (statusFilter !== "all") params.append("status", statusFilter);
      const response = await fetch(`/api/admin/fred/eligible-orders?${params}`);
      if (!response.ok) throw new Error("Failed to fetch all orders");
      const data = await response.json();
      const allIds = (data.orders || []).map((o: any) => o.bigcommerceOrderId);
      setSelectedOrders(allIds);
      setSelectAllAcrossPages(true);
      toast({
        title: "All orders selected",
        description: `${allIds.length} eligible orders selected for sync.`
      });
    } catch (err) {
      toast({ title: "Error", description: "Failed to select all orders", variant: "destructive" });
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "success":
        return <Badge className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20 hover:bg-emerald-500/20 shadow-none">Synced</Badge>;
      case "pending":
        return <Badge className="bg-amber-500/10 text-amber-600 border-amber-500/20 hover:bg-amber-500/20 shadow-none">Pending</Badge>;
      case "failed":
        return <Badge className="bg-red-500/10 text-red-600 border-red-500/20 hover:bg-red-500/20 shadow-none">Failed</Badge>;
      case "manual_review":
        return <Badge className="bg-orange-500/10 text-orange-600 border-orange-500/20 hover:bg-orange-500/20 shadow-none">Manual Review</Badge>;
      case "not_synced":
        return <Badge variant="outline" className="text-muted-foreground/70 border-muted-foreground/20 shadow-none">Not Synced</Badge>;
      case "reversed":
        return <Badge className="bg-blue-500/10 text-blue-600 border-blue-500/20 hover:bg-blue-500/20 shadow-none flex items-center gap-1 w-fit"><RotateCcw className="w-3 h-3" />Reversed</Badge>;
      case "reversal_failed":
        return <Badge className="bg-red-500 text-white hover:bg-red-600 shadow-none flex items-center gap-1 w-fit"><RotateCcw className="w-3 h-3" />Reversal Failed</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const filteredOrders: any[] = ordersData?.orders || [];
  const isSearching = !!orderSearch.trim();

  return (
    <Card>
      <CardHeader>
        <div className="flex justify-between items-start">
          <div>
            <CardTitle>Fred Order Sync</CardTitle>
            <CardDescription>
              Search and sync orders to Fred POS
              {ordersData?.minOrderId && !isSearching && (
                <span className="block mt-1 text-xs">
                  Showing orders from <strong>#{ordersData.minOrderId}</strong> onwards
                </span>
              )}
              {!ordersData?.minOrderId && ordersData?.syncFromDate && !isSearching && (
                <span className="block mt-1 text-xs">
                  Showing eligible orders since: <strong>{ordersData.syncFromDate}</strong>
                </span>
              )}
              {isSearching && (
                <span className="block mt-1 text-xs text-blue-600 dark:text-blue-400">
                  Searching all orders — including those not yet eligible for sync
                </span>
              )}
            </CardDescription>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setBulkImportOpen(true)}
          >
            <Upload className="w-4 h-4 mr-2" />
            Bulk Import Orders
          </Button>
        </div>

        {/* Primary search row */}
        <div className="mt-3 flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search by order # or customer name..."
              value={orderSearch}
              onChange={e => setOrderSearch(e.target.value)}
              className="pl-8"
            />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="Filter by status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Orders</SelectItem>
              <SelectItem value="not_synced">Not Synced</SelectItem>
              <SelectItem value="pending">Pending</SelectItem>
              <SelectItem value="success">Synced</SelectItem>
              <SelectItem value="failed">Failed</SelectItem>
              <SelectItem value="manual_review">Manual Review</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Secondary: Quick Sync (compact, muted) */}
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground shrink-0">Sync specific order #:</span>
          <div className="relative">
            <Hash className="absolute left-2 top-1.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              placeholder="e.g. 517695"
              value={quickSyncOrderId}
              onChange={e => setQuickSyncOrderId(e.target.value.replace(/\D/g, ""))}
              onKeyDown={e => { if (e.key === "Enter" && quickSyncOrderId) quickSyncMutation.mutate(quickSyncOrderId); }}
              className="pl-7 h-7 text-xs w-[130px]"
            />
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 text-xs px-2 text-muted-foreground hover:text-foreground"
            disabled={!quickSyncOrderId || quickSyncMutation.isPending}
            onClick={() => quickSyncMutation.mutate(quickSyncOrderId)}
          >
            <Send className="w-3 h-3 mr-1" />
            {quickSyncMutation.isPending ? "Syncing..." : "Sync"}
          </Button>
        </div>
      </CardHeader>
      <BulkOrderImportModal
        open={bulkImportOpen}
        onClose={() => setBulkImportOpen(false)}
        onComplete={() => { refetch(); }}
      />
      <CardContent>
        {isLoading ? (
          <div className="text-center py-8">Loading orders...</div>
        ) : !ordersData?.orders || ordersData.orders.length === 0 ? (
          <div className="text-center py-12">
            <Package className="w-12 h-12 mx-auto text-muted-foreground mb-3" />
            <p className="text-muted-foreground">No orders found</p>
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="text-center py-12">
            <Search className="w-12 h-12 mx-auto text-muted-foreground mb-3" />
            <p className="text-muted-foreground">No orders match your search</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <div className="min-w-[480px]">
            <div className="mb-4 flex justify-between items-center bg-muted/30 p-3 rounded-lg border">
              <div className="flex items-center gap-3">
                <Checkbox
                  checked={filteredOrders.length > 0 && selectedOrders.length === filteredOrders.length}
                  onCheckedChange={() => handleSelectAll()}
                  id="select-all"
                />
                <label htmlFor="select-all" className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer">
                  Select all on this page
                </label>
                <span className="text-sm text-muted-foreground ml-2">
                  ({selectedOrders.length} selected)
                </span>
              </div>
              <Button
                disabled={selectedOrders.length === 0 || bulkSyncMutation.isPending}
                onClick={() => bulkSyncMutation.mutate(selectedOrders)}
                data-testid="button-bulk-sync"
              >
                <Send className="w-4 h-4 mr-2" />
                {bulkSyncMutation.isPending ? "Syncing..." : `Sync ${selectedOrders.length} Orders`}
              </Button>
            </div>
            
            {!isSearching && filteredOrders.length > 0 && selectedOrders.length === filteredOrders.length && ordersData?.total > PAGE_SIZE && !selectAllAcrossPages && (
              <div className="mb-4 p-3 bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900 rounded-lg flex items-center gap-3">
                <Info className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                <span className="text-sm text-blue-800 dark:text-blue-300 flex-1">
                  All {filteredOrders.length} orders on this page are selected. There are <strong>{ordersData.total}</strong> total eligible orders.
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  className="shrink-0 border-blue-300 dark:border-blue-700 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/40"
                  onClick={handleSelectAllAcrossPages}
                >
                  Select all {ordersData.total} orders
                </Button>
              </div>
            )}
            {selectAllAcrossPages && (
              <div className="mb-4 p-3 bg-blue-100/60 dark:bg-blue-900/30 border border-blue-300 dark:border-blue-700 rounded-lg flex items-center gap-3">
                <CheckCircle2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                <span className="text-sm text-blue-800 dark:text-blue-300 flex-1 font-medium">
                  All {selectedOrders.length} eligible orders are selected across all pages.
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  className="shrink-0 text-blue-700 dark:text-blue-300 hover:bg-blue-200 dark:hover:bg-blue-900/50"
                  onClick={() => { setSelectedOrders([]); setSelectAllAcrossPages(false); }}
                >
                  Clear selection
                </Button>
              </div>
            )}

            {/* Orders table with fixed column widths for perfect alignment */}
            <div className="border rounded-lg overflow-hidden">
              <table className="w-full table-fixed">
                <colgroup>
                  <col style={{width: '40px'}} />
                  <col />
                  <col style={{width: '22%'}} />
                  <col style={{width: '22%'}} />
                  <col style={{width: '15%'}} />
                  <col style={{width: '40px'}} />
                  <col style={{width: '40px'}} />
                </colgroup>
                <thead>
                  <tr className="bg-muted/40 border-b text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    <th className="px-3 py-2 text-left w-10" />
                    <th className="px-3 py-2 text-left min-w-0">Order Details</th>
                    <th className="px-3 py-2 text-left min-w-0">Status & Total</th>
                    <th className="px-3 py-2 text-left min-w-0 hidden md:table-cell">Fred Sync Status</th>
                    <th className="px-3 py-2 text-left min-w-0 hidden lg:table-cell">Order Date</th>
                    <th className="px-3 py-2 w-10" />
                    <th className="px-3 py-2 w-10" />
                  </tr>
                </thead>
                <tbody>
                  {filteredOrders.map((order: any) => {
                    const isExpanded = expandedOrders.has(order.bigcommerceOrderId);
                    return (
                      <React.Fragment key={order.id}>
                        <tr
                          className="border-b last:border-b-0 hover:bg-muted/30 transition-colors cursor-pointer"
                          data-testid={`order-row-${order.bigcommerceOrderId}`}
                          onClick={() => setExpandedOrders(prev => {
                            const next = new Set(prev);
                            if (next.has(order.bigcommerceOrderId)) next.delete(order.bigcommerceOrderId);
                            else next.add(order.bigcommerceOrderId);
                            return next;
                          })}
                        >
                          <td className="px-3 py-3 w-10" onClick={(e) => e.stopPropagation()}>
                            <Checkbox
                              checked={selectedOrders.includes(order.bigcommerceOrderId)}
                              onCheckedChange={() => handleToggleOrder(order.bigcommerceOrderId)}
                            />
                          </td>
                          <td className="px-3 py-3 min-w-0">
                            <div className="min-w-0 overflow-hidden">
                              <div className="font-semibold text-foreground truncate">#{order.bigcommerceOrderId}</div>
                              <div className="text-sm text-muted-foreground truncate mt-0.5">{order.customerName}</div>
                            </div>
                          </td>
                          <td className="px-3 py-3 min-w-0">
                            <div className="min-w-0 overflow-hidden">
                              <div className="text-sm font-medium text-foreground truncate capitalize">{order.orderStatus}</div>
                              <div className="text-sm text-muted-foreground mt-0.5 font-medium">${order.orderTotal}</div>
                            </div>
                          </td>
                          <td className="px-3 py-3 min-w-0 hidden md:table-cell">
                            <div className="min-w-0 overflow-hidden">
                              <div className="w-fit">{getStatusBadge(order.fredSyncStatus)}</div>
                              {order.fredTransactionNumber && (
                                <div className="text-xs text-muted-foreground mt-1 font-mono bg-muted/50 px-1.5 py-0.5 rounded w-fit max-w-full truncate">
                                  Txn: {order.fredTransactionNumber}
                                </div>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-3 min-w-0 hidden lg:table-cell">
                            <div className="text-sm text-muted-foreground font-medium truncate">
                              {(order.dateCreated || order.createdAt) && new Date(order.dateCreated || order.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                            </div>
                          </td>
                          <td className="px-3 py-3 w-10" onClick={(e) => e.stopPropagation()}>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0">
                                  <MoreVertical className="w-4 h-4" />
                                  <span className="sr-only">Order actions</span>
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem
                                  onSelect={() => fetchPayload(order.bigcommerceOrderId, true)}
                                  data-testid={`button-test-payload-${order.bigcommerceOrderId}`}
                                >
                                  <Code className="w-4 h-4 mr-2" />
                                  Test Payload
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onSelect={() => fetchPayload(order.bigcommerceOrderId, false)}
                                  data-testid={`button-view-payload-${order.bigcommerceOrderId}`}
                                >
                                  <Code className="w-4 h-4 mr-2" />
                                  View Payload
                                </DropdownMenuItem>
                                {order.fredTransactionNumber && order.fredSyncStatus !== 'reversed' && (
                                  <>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem
                                      onSelect={() => {
                                        setReverseConfirmOrderId(order.bigcommerceOrderId);
                                        setReverseConfirmTxn(order.fredTransactionNumber);
                                      }}
                                      className="text-destructive focus:text-destructive"
                                    >
                                      <RotateCcw className="w-4 h-4 mr-2" />
                                      Reverse POS Sale
                                    </DropdownMenuItem>
                                  </>
                                )}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </td>
                          <td className="px-3 py-3 w-10">
                            <ChevronDown className={`w-4 h-4 text-muted-foreground transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`} />
                          </td>
                        </tr>
                        {isExpanded && (
                          <tr className="border-b last:border-b-0 bg-muted/10">
                            <td colSpan={7} className="px-6 py-4">
                              <div className="space-y-4">
                                <div>
                                  <h4 className="font-semibold mb-3">Order Items</h4>
                                  <div className="space-y-2">
                                    {order.items && order.items.map((item: any, idx: number) => {
                                      const priceIncTax = parseFloat(item.price_inc_tax || item.base_price || 0);
                                      const totalIncTax = parseFloat(item.total_inc_tax || 0);
                                      const totalExTax = parseFloat(item.total_ex_tax || 0);
                                      const itemTax = totalIncTax - totalExTax;
                                      const hasTax = itemTax > 0;
                                      return (
                                        <div key={idx} className="bg-muted p-3 rounded-lg">
                                          <div className="grid grid-cols-5 gap-4">
                                            <div>
                                              <div className="text-sm font-medium">SKU</div>
                                              <div className="font-mono text-sm">{item.sku}</div>
                                            </div>
                                            <div className="col-span-2">
                                              <div className="text-sm font-medium">Product Name</div>
                                              <div className="text-sm">{item.name}</div>
                                            </div>
                                            <div>
                                              <div className="text-sm font-medium">Quantity</div>
                                              <div className="text-sm">{item.quantity}</div>
                                            </div>
                                            <div>
                                              <div className="text-sm font-medium">Tax Status</div>
                                              <div className="text-sm">
                                                {hasTax ? (
                                                  <Badge variant="default" className="text-xs">GST Applied</Badge>
                                                ) : (
                                                  <Badge variant="outline" className="text-xs">No Tax</Badge>
                                                )}
                                              </div>
                                            </div>
                                          </div>
                                          <div className="grid grid-cols-4 gap-4 mt-2">
                                            <div>
                                              <div className="text-sm font-medium">Unit Price</div>
                                              <div className="text-sm">${priceIncTax.toFixed(2)}</div>
                                            </div>
                                            <div>
                                              <div className="text-sm font-medium">Total Price</div>
                                              <div className="text-sm">${totalIncTax.toFixed(2)}</div>
                                            </div>
                                            <div>
                                              <div className="text-sm font-medium">GST</div>
                                              <div className="text-sm">${itemTax.toFixed(2)}</div>
                                            </div>
                                          </div>
                                        </div>
                                      );
                                    })}
                                    {/* Shipping Line Item - Always 10% GST */}
                                    {order.shippingCostIncTax && parseFloat(order.shippingCostIncTax) > 0 && (() => {
                                      const shippingIncTax = parseFloat(order.shippingCostIncTax);
                                      const shippingGST = shippingIncTax / 11;
                                      return (
                                        <div className="bg-blue-50 dark:bg-blue-950 p-3 rounded-lg border border-blue-200 dark:border-blue-800">
                                          <div className="grid grid-cols-5 gap-4">
                                            <div>
                                              <div className="text-sm font-medium">SKU</div>
                                              <div className="font-mono text-sm text-blue-600 dark:text-blue-400">webshipping</div>
                                            </div>
                                            <div className="col-span-2">
                                              <div className="text-sm font-medium">Product Name</div>
                                              <div className="text-sm">Shipping Cost</div>
                                            </div>
                                            <div>
                                              <div className="text-sm font-medium">Quantity</div>
                                              <div className="text-sm">1</div>
                                            </div>
                                            <div>
                                              <div className="text-sm font-medium">Tax Status</div>
                                              <div className="text-sm">
                                                <Badge variant="default" className="text-xs">10% GST</Badge>
                                              </div>
                                            </div>
                                          </div>
                                          <div className="grid grid-cols-4 gap-4 mt-2">
                                            <div>
                                              <div className="text-sm font-medium">Unit Price</div>
                                              <div className="text-sm">${shippingIncTax.toFixed(2)}</div>
                                            </div>
                                            <div>
                                              <div className="text-sm font-medium">Total Price</div>
                                              <div className="text-sm">${shippingIncTax.toFixed(2)}</div>
                                            </div>
                                            <div>
                                              <div className="text-sm font-medium">GST</div>
                                              <div className="text-sm">${shippingGST.toFixed(2)}</div>
                                            </div>
                                          </div>
                                        </div>
                                      );
                                    })()}
                                  </div>
                                </div>
                                {/* Order Totals */}
                                <div className="border-t pt-3">
                                  <div className="grid grid-cols-3 gap-4 text-sm">
                                    <div>
                                      <div className="font-medium">Subtotal</div>
                                      <div>${parseFloat(order.subtotalIncTax || 0).toFixed(2)}</div>
                                    </div>
                                    <div>
                                      <div className="font-medium">Shipping</div>
                                      <div>${parseFloat(order.shippingCostIncTax || 0).toFixed(2)}</div>
                                    </div>
                                    <div>
                                      <div className="font-medium">Total</div>
                                      <div className="text-lg font-semibold">${parseFloat(order.totalIncTax || order.orderTotal || 0).toFixed(2)}</div>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="mt-4 flex items-center justify-between">
              <span className="text-sm text-muted-foreground">
                {isSearching
                  ? `${filteredOrders.length} order(s) found`
                  : `Showing ${page * PAGE_SIZE + 1}–${Math.min((page + 1) * PAGE_SIZE, ordersData.total)} of ${ordersData.total} eligible orders`}
              </span>
              {!isSearching && ordersData.total > PAGE_SIZE && (
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page === 0}
                    onClick={() => setPage(p => p - 1)}
                  >
                    <ChevronLeft className="w-4 h-4 mr-1" />
                    Previous
                  </Button>
                  <span className="text-sm text-muted-foreground">
                    Page {page + 1} of {Math.ceil(ordersData.total / PAGE_SIZE)}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={(page + 1) * PAGE_SIZE >= ordersData.total}
                    onClick={() => setPage(p => p + 1)}
                  >
                    Next
                    <ChevronRight className="w-4 h-4 ml-1" />
                  </Button>
                </div>
              )}
            </div>
            </div>
          </div>
        )}
      </CardContent>

      {/* Reverse POS Sale Confirmation Dialog */}
      <AlertDialog open={!!reverseConfirmOrderId} onOpenChange={(open) => { if (!open) { setReverseConfirmOrderId(null); setReverseConfirmTxn(null); } }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reverse POS Sale</AlertDialogTitle>
            <AlertDialogDescription>
              This will reverse the entire Fred POS sale for order <strong>#{reverseConfirmOrderId}</strong>
              {reverseConfirmTxn && <> (transaction <strong>{reverseConfirmTxn}</strong>)</>}.
              <br /><br />
              This applies to the whole sale and cannot be undone. Are you sure you want to continue?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => reverseConfirmOrderId && reverseMutation.mutate(reverseConfirmOrderId)}
              disabled={reverseMutation.isPending}
            >
              {reverseMutation.isPending ? (
                <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Reversing...</>
              ) : (
                <><RotateCcw className="w-4 h-4 mr-2" />Reverse Sale</>
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Fred Payload Preview Dialog */}
      <Dialog open={!!payloadPreview} onOpenChange={() => setPayloadPreview(null)}>
        <DialogContent className="max-w-3xl max-h-[80vh] overflow-auto">
          <DialogHeader>
            <DialogTitle>Fred POS Payload - Order #{payloadPreview?.orderId}</DialogTitle>
            <DialogDescription>
              This is the JSON payload that will be sent to Fred POS for this order
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex justify-end">
              <Button
                onClick={copyPayload}
                variant="outline"
                size="sm"
                data-testid="button-copy-payload"
              >
                <Copy className="w-4 h-4 mr-2" />
                Copy to Clipboard
              </Button>
            </div>
            <div className="bg-muted p-4 rounded-lg overflow-auto">
              <pre className="text-sm">
                {JSON.stringify(payloadPreview?.payload, null, 2)}
              </pre>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

// Fred Stock Monitor Component
function FredStockMonitor() {
  const [search, setSearch] = useState("");
  const [sohFilter, setSohFilter] = useState("all");
  const [supplierFilter, setSupplierFilter] = useState("all");
  const [sortCol, setSortCol] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [barcodeModal, setBarcodeModal] = useState<{ open: boolean; barcode: string; name: string }>({ open: false, barcode: "", name: "" });
  const { toast } = useToast();

  const { data: stockData, isLoading } = useQuery({
    queryKey: ["/api/admin/fred/stock/low"],
    queryFn: async () => {
      const response = await fetch("/api/admin/fred/stock/low?threshold=10");
      if (!response.ok) throw new Error("Failed to fetch stock data");
      return response.json();
    }
  });

  const fmt = (val: string | null | undefined) =>
    val && parseFloat(val) ? `$${parseFloat(val).toFixed(2)}` : "—";

  const handleSort = (col: string) => {
    if (sortCol === col) {
      setSortDir(d => d === "asc" ? "desc" : "asc");
    } else {
      setSortCol(col);
      setSortDir("asc");
    }
  };

  const SortIcon = ({ col }: { col: string }) => {
    if (sortCol !== col) return <span className="ml-1 text-muted-foreground/40">↕</span>;
    return <span className="ml-1">{sortDir === "asc" ? "↑" : "↓"}</span>;
  };

  const uniqueSuppliers: string[] = stockData
    ? Array.from(new Set(stockData.map((i: any) => i.primaryVendorName).filter(Boolean))).sort() as string[]
    : [];

  const processed = (stockData ?? [])
    .filter((item: any) => {
      const q = search.toLowerCase();
      if (q && ![item.code, item.sku, item.itemName, item.primaryVendorName, item.primaryVendorCode]
        .filter(Boolean).some((f: string) => f.toLowerCase().includes(q))) return false;

      const soh = parseFloat(item.stockOnHand || "0");
      if (sohFilter === "inStock" && soh <= 5) return false;
      if (sohFilter === "lowStock" && (soh <= 0 || soh > 5)) return false;
      if (sohFilter === "outOfStock" && soh > 0) return false;

      if (supplierFilter !== "all" && item.primaryVendorName !== supplierFilter) return false;
      return true;
    })
    .sort((a: any, b: any) => {
      if (!sortCol) return 0;
      let av: any, bv: any;
      if (sortCol === "soh") {
        av = parseFloat(a.stockOnHand || "0");
        bv = parseFloat(b.stockOnHand || "0");
      } else if (sortCol === "cost") {
        av = parseFloat(a.costPrice || "0");
        bv = parseFloat(b.costPrice || "0");
      } else if (sortCol === "retail") {
        av = parseFloat(a.retailPrice || "0");
        bv = parseFloat(b.retailPrice || "0");
      } else if (sortCol === "updated") {
        av = a.syncedAt ? new Date(a.syncedAt).getTime() : 0;
        bv = b.syncedAt ? new Date(b.syncedAt).getTime() : 0;
      } else if (sortCol === "code") {
        av = (a.code || a.sku || "").toLowerCase();
        bv = (b.code || b.sku || "").toLowerCase();
      } else if (sortCol === "name") {
        av = (a.itemName || "").toLowerCase();
        bv = (b.itemName || "").toLowerCase();
      } else if (sortCol === "supplier") {
        av = (a.primaryVendorName || "").toLowerCase();
        bv = (b.primaryVendorName || "").toLowerCase();
      } else if (sortCol === "pde") {
        av = (a.primaryVendorCode || "").toLowerCase();
        bv = (b.primaryVendorCode || "").toLowerCase();
      }
      if (av < bv) return sortDir === "asc" ? -1 : 1;
      if (av > bv) return sortDir === "asc" ? 1 : -1;
      return 0;
    });

  const thClass = "px-4 py-2 text-left text-sm font-medium whitespace-nowrap cursor-pointer select-none hover:text-foreground";

  return (
    <Card>
      <CardHeader>
        <CardTitle>Stock Monitoring</CardTitle>
        <CardDescription>Monitor stock items from Fred POS</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex flex-wrap gap-2 mb-4">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search code, name, supplier, PDE…"
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="pl-8"
            />
          </div>
          <Select value={sohFilter} onValueChange={setSohFilter}>
            <SelectTrigger className="w-[170px]">
              <SelectValue placeholder="SOH filter" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Items</SelectItem>
              <SelectItem value="inStock">In Stock (&gt; 5)</SelectItem>
              <SelectItem value="lowStock">Low Stock (1–5)</SelectItem>
              <SelectItem value="outOfStock">Out of Stock (0)</SelectItem>
            </SelectContent>
          </Select>
          <Select value={supplierFilter} onValueChange={setSupplierFilter}>
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="All Suppliers" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Suppliers</SelectItem>
              {uniqueSuppliers.map((s: string) => (
                <SelectItem key={s} value={s}>{s}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {isLoading ? (
          <div className="text-center py-8">Loading stock data...</div>
        ) : stockData && stockData.length > 0 ? (
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">
              Showing {processed.length} of {stockData.length} items
            </p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-max">
                <thead className="border-b">
                  <tr>
                    <th className={thClass} onClick={() => handleSort("code")}>Code<SortIcon col="code" /></th>
                    <th className={thClass} onClick={() => handleSort("name")}>Name<SortIcon col="name" /></th>
                    <th className={thClass} onClick={() => handleSort("soh")}>SOH<SortIcon col="soh" /></th>
                    <th className={thClass} onClick={() => handleSort("cost")}>Cost<SortIcon col="cost" /></th>
                    <th className={thClass} onClick={() => handleSort("retail")}>Retail (inc GST)<SortIcon col="retail" /></th>
                    <th className={thClass} onClick={() => handleSort("supplier")}>Supplier<SortIcon col="supplier" /></th>
                    <th className={thClass} onClick={() => handleSort("pde")}>PDE<SortIcon col="pde" /></th>
                    <th className="px-4 py-2 text-left text-sm font-medium whitespace-nowrap">Barcode</th>
                    <th className={thClass} onClick={() => handleSort("updated")}>Last Updated<SortIcon col="updated" /></th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {processed.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-8 text-center text-sm text-muted-foreground">
                        No items match your filters
                      </td>
                    </tr>
                  ) : processed.map((item: any) => (
                    <tr key={item.id} className="hover:bg-muted/50">
                      <td className="px-4 py-2 text-sm font-mono">{item.code || item.sku || "—"}</td>
                      <td className="px-4 py-2 text-sm">{item.itemName || "—"}</td>
                      <td className="px-4 py-2 text-sm">
                        <Badge variant={parseFloat(item.stockOnHand || "0") > 5 ? "default" : "destructive"}>
                          {parseFloat(item.stockOnHand || "0")}
                        </Badge>
                      </td>
                      <td className="px-4 py-2 text-sm">{fmt(item.costPrice)}</td>
                      <td className="px-4 py-2 text-sm">{fmt(item.retailPrice)}</td>
                      <td className="px-4 py-2 text-sm">{item.primaryVendorName || "—"}</td>
                      <td className="px-4 py-2 text-sm font-mono">{item.primaryVendorCode || "—"}</td>
                      <td className="px-4 py-2 text-sm text-center">
                        {item.barcode ? (
                          <button
                            onClick={() => setBarcodeModal({ open: true, barcode: item.barcode, name: item.itemName || item.code || "Item" })}
                            className="text-muted-foreground hover:text-foreground transition-colors"
                            title={item.barcode}
                          >
                            <ScanBarcode className="w-4 h-4" />
                          </button>
                        ) : "—"}
                      </td>
                      <td className="px-4 py-2 text-sm text-muted-foreground whitespace-nowrap">
                        {item.syncedAt ? new Date(item.syncedAt).toLocaleDateString('en-GB') : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="text-center py-12">
            <Package className="w-12 h-12 mx-auto text-muted-foreground mb-3" />
            <p className="text-muted-foreground">No stock items found</p>
          </div>
        )}
      </CardContent>

      <Dialog open={barcodeModal.open} onOpenChange={open => setBarcodeModal(m => ({ ...m, open }))}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-base">{barcodeModal.name}</DialogTitle>
            <DialogDescription>Barcode</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col items-center gap-4 py-2">
            <ScanBarcode className="w-10 h-10 text-muted-foreground" />
            <span className="text-2xl font-mono tracking-widest select-all">{barcodeModal.barcode}</span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                navigator.clipboard.writeText(barcodeModal.barcode);
                toast({ title: "Copied", description: "Barcode copied to clipboard" });
              }}
            >
              <Copy className="w-4 h-4 mr-2" /> Copy
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

// Fred Sync Logs Component
function FredSyncLogs() {
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [logSearch, setLogSearch] = useState<string>("");
  const [deleteConfirmId, setDeleteConfirmId] = useState<number | null>(null);
  const { toast } = useToast();
  
  const { data: logsData, isLoading } = useQuery({
    queryKey: ["/api/admin/fred/order-sync-logs", statusFilter],
    queryFn: async () => {
      const params = new URLSearchParams({ limit: "100" });
      if (statusFilter !== "all") {
        params.append("status", statusFilter);
      }
      const response = await fetch(`/api/admin/fred/order-sync-logs?${params}`);
      if (!response.ok) throw new Error("Failed to fetch logs");
      return response.json();
    }
  });

  const retrySyncMutation = useMutation({
    mutationFn: async (orderId: string) => {
      const response = await apiRequest("POST", `/api/admin/fred/sync-order/${orderId}`, { dryRun: false });
      return response.json();
    },
    onSuccess: (data: any) => {
      if (data.success) {
        toast({
          title: "Order Synced to Fred",
          description: `Transaction: ${data.fredTransactionNumber || 'N/A'}`
        });
      } else {
        toast({
          title: "Sync Failed",
          description: data.error || "Order sync failed. Check logs for details.",
          variant: "destructive"
        });
      }
      queryClient.invalidateQueries({ queryKey: ["/api/admin/fred/order-sync-logs"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/fred/manual-review"] });
    },
    onError: (error: Error) => {
      toast({
        title: "Retry Failed",
        description: error.message,
        variant: "destructive"
      });
    }
  });

  const deleteSyncLogMutation = useMutation({
    mutationFn: async (id: number) => {
      const response = await apiRequest("DELETE", `/api/admin/fred/sync-logs/${id}`, {});
      return response.json();
    },
    onSuccess: () => {
      toast({ title: "Log entry deleted" });
      setDeleteConfirmId(null);
      queryClient.invalidateQueries({ queryKey: ["/api/admin/fred/order-sync-logs"] });
    },
    onError: (error: Error) => {
      toast({ title: "Delete Failed", description: error.message, variant: "destructive" });
      setDeleteConfirmId(null);
    }
  });

  const { data: manualReviewQueueData } = useQuery({
    queryKey: ["/api/admin/fred/manual-review"],
  });

  const resetFromLogMutation = useMutation({
    mutationFn: async (reviewItemId: number) => {
      const response = await apiRequest("POST", `/api/admin/fred/manual-review/${reviewItemId}`, { action: "reset" });
      return response.json();
    },
    onSuccess: () => {
      toast({ title: "Order reset to pending sync queue" });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/fred/order-sync-logs"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/fred/manual-review"] });
    },
    onError: (error: Error) => {
      toast({ title: "Reset Failed", description: error.message, variant: "destructive" });
    }
  });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "success":
        return <Badge className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20 hover:bg-emerald-500/20 shadow-none"><CheckCircle2 className="w-3 h-3 mr-1" /> Success</Badge>;
      case "failed":
        return <Badge className="bg-red-500/10 text-red-600 border-red-500/20 hover:bg-red-500/20 shadow-none"><XCircle className="w-3 h-3 mr-1" /> Failed</Badge>;
      case "manual_review":
        return <Badge className="bg-orange-500/10 text-orange-600 border-orange-500/20 hover:bg-orange-500/20 shadow-none"><AlertTriangle className="w-3 h-3 mr-1" /> Manual Review</Badge>;
      case "pending":
        return <Badge className="bg-amber-500/10 text-amber-600 border-amber-500/20 hover:bg-amber-500/20 shadow-none"><Clock className="w-3 h-3 mr-1" /> Pending</Badge>;
      default:
        return <Badge variant="outline" className="text-muted-foreground/70 border-muted-foreground/20 shadow-none"><Info className="w-3 h-3 mr-1" /> {status}</Badge>;
    }
  };

  const formatRelativeTime = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);
    if (diffInSeconds < 60) return "Just now";
    if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)} mins ago`;
    if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)} hours ago`;
    if (diffInSeconds < 2592000) return `${Math.floor(diffInSeconds / 86400)} days ago`;
    return "";
  };
  
  const formatHumanTime = (dateString: string) => {
    const date = new Date(dateString);
    const day = date.getDate();
    const month = date.toLocaleString('default', { month: 'short' });
    const year = date.getFullYear();
    const time = date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    return `${day} ${month} ${year} at ${time}`;
  };

  const logSearchQ = logSearch.trim().toLowerCase();
  const filteredLogs: any[] = logsData
    ? logSearchQ
      ? logsData.filter((l: any) =>
          l.bigcommerceOrderId?.toString().includes(logSearchQ) ||
          l.fredTransactionNumber?.toLowerCase().includes(logSearchQ)
        )
      : logsData
    : [];

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2">
          <div>
            <CardTitle>Fred Sync Logs</CardTitle>
            <CardDescription>
              View order sync attempts and status
            </CardDescription>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search order # or transaction..."
                value={logSearch}
                onChange={e => setLogSearch(e.target.value)}
                className="pl-8 w-full sm:w-[220px]"
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-full sm:w-[180px]">
                <SelectValue placeholder="Filter by status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Logs</SelectItem>
              <SelectItem value="success">Success</SelectItem>
              <SelectItem value="failed">Failed</SelectItem>
              <SelectItem value="manual_review">Manual Review</SelectItem>
              <SelectItem value="pending">Pending</SelectItem>
            </SelectContent>
            </Select>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="text-center py-8">Loading logs...</div>
        ) : !logsData || logsData.length === 0 ? (
          <div className="text-center py-12">
            <Info className="w-12 h-12 mx-auto text-muted-foreground mb-3" />
            <p className="text-muted-foreground">No sync logs yet</p>
          </div>
        ) : filteredLogs.length === 0 ? (
          <div className="text-center py-12">
            <Search className="w-12 h-12 mx-auto text-muted-foreground mb-3" />
            <p className="text-muted-foreground">No logs match your search</p>
          </div>
        ) : (
          <Accordion type="multiple" className="space-y-2">
            {filteredLogs.map((log: any) => (
              <AccordionItem
                key={log.id}
                value={`log-${log.id}`}
                className="border rounded-lg bg-card overflow-hidden shadow-sm transition-all hover:border-border/80 px-4"
                data-testid={`log-${log.id}`}
              >
                <AccordionTrigger className="hover:no-underline py-4">
                  <div className="flex items-center justify-between w-full pr-4">
                    <div className="flex items-center gap-4">
                      {getStatusBadge(log.syncStatus)}
                      <div className="text-left">
                        <div className="flex items-center gap-2">
                          <h4 className="font-medium text-foreground">Order #{log.bigcommerceOrderId}</h4>
                        </div>
                        {log.fredTransactionNumber && (
                          <p className="hidden sm:block text-sm text-muted-foreground mt-0.5">
                            Transaction: <span className="font-mono">{log.fredTransactionNumber}</span>
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="hidden sm:flex items-center gap-6">
                      <div className="text-right flex flex-col">
                        <span className="text-sm font-medium text-foreground">{formatHumanTime(log.createdAt)}</span>
                        <span className="text-xs text-muted-foreground">{formatRelativeTime(log.createdAt)}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        {(log.syncStatus === "failed" || log.syncStatus === "manual_review") && (
                          <Button
                            size="sm"
                            variant="secondary"
                            className="bg-secondary/50 hover:bg-secondary border shadow-none"
                            onClick={(e) => { e.stopPropagation(); retrySyncMutation.mutate(log.bigcommerceOrderId); }}
                            disabled={retrySyncMutation.isPending}
                          >
                            <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${retrySyncMutation.isPending ? 'animate-spin' : ''}`} />
                            Retry Sync
                          </Button>
                        )}
                        {(log.syncStatus === "failed" || log.syncStatus === "skipped") && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-red-600 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/30 h-8 w-8 p-0"
                            onClick={(e) => { e.stopPropagation(); setDeleteConfirmId(log.id); }}
                            disabled={deleteSyncLogMutation.isPending}
                            title="Delete log entry"
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        )}
                      </div>
                    </div>
                    <div className="sm:hidden">
                      {(log.syncStatus === "failed" || log.syncStatus === "manual_review" || log.syncStatus === "skipped") && (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-8 w-8 p-0"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <MoreVertical className="w-4 h-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            {(log.syncStatus === "failed" || log.syncStatus === "manual_review") && (
                              <DropdownMenuItem
                                onClick={(e) => { e.stopPropagation(); retrySyncMutation.mutate(log.bigcommerceOrderId); }}
                                disabled={retrySyncMutation.isPending}
                              >
                                <RefreshCw className="w-4 h-4 mr-2" />
                                Retry Sync
                              </DropdownMenuItem>
                            )}
                            {log.syncStatus === "manual_review" && (() => {
                              const reviewItem = (manualReviewQueueData as any[])?.find((r: any) => r.bigcommerceOrderId === log.bigcommerceOrderId);
                              return reviewItem ? (
                                <DropdownMenuItem
                                  onClick={(e) => { e.stopPropagation(); resetFromLogMutation.mutate(reviewItem.id); }}
                                  disabled={resetFromLogMutation.isPending}
                                >
                                  <RotateCcw className="w-4 h-4 mr-2" />
                                  Reset (remove from queue)
                                </DropdownMenuItem>
                              ) : null;
                            })()}
                            {(log.syncStatus === "failed" || log.syncStatus === "skipped") && (
                              <DropdownMenuItem
                                onClick={(e) => { e.stopPropagation(); setDeleteConfirmId(log.id); }}
                                className="text-destructive focus:text-destructive"
                                disabled={deleteSyncLogMutation.isPending}
                              >
                                <Trash2 className="w-4 h-4 mr-2" />
                                Delete
                              </DropdownMenuItem>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}
                    </div>
                  </div>
                </AccordionTrigger>
                <AccordionContent className="pb-4">
                  <div className="space-y-4 pt-2">
                    {log.errorMessage && (
                      <div className="p-3 bg-red-500/10 dark:bg-red-900/10 border border-red-500/20 rounded-md max-h-40 overflow-y-auto">
                        <p className="text-sm text-red-600 dark:text-red-400 whitespace-pre-wrap font-mono text-xs">{log.errorMessage}</p>
                      </div>
                    )}

                    {log.unmappedSkus && log.unmappedSkus.length > 0 && (
                      <div>
                        <p className="text-sm font-medium">Unmapped SKUs:</p>
                        <div className="flex flex-wrap gap-1 mt-1">
                          {log.unmappedSkus.map((sku: string, idx: number) => (
                            <Badge key={idx} variant="outline" className="font-mono text-xs">
                              {sku}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}

                    {log.orderItems && log.orderItems.length > 0 ? (
                      <div className="border rounded-md overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead className="bg-muted/30 text-xs uppercase text-muted-foreground">
                            <tr>
                              <th className="text-left px-4 py-2 font-medium whitespace-nowrap">SKU</th>
                              <th className="text-left px-4 py-2 font-medium">Description</th>
                              <th className="text-right px-4 py-2 font-medium">Qty</th>
                              <th className="text-right px-4 py-2 font-medium whitespace-nowrap">Price (inc. tax)</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border">
                            {log.orderItems.map((item: any, idx: number) => (
                              <tr key={idx} className="hover:bg-muted/30">
                                <td className="px-4 py-2.5 font-mono text-xs">
                                  <span className="bg-muted px-1.5 py-0.5 rounded border">{item.sku}</span>
                                </td>
                                <td className="px-4 py-2.5 text-foreground">{item.name}</td>
                                <td className="px-4 py-2.5 text-right">{item.quantity}</td>
                                <td className="px-4 py-2.5 text-right font-medium">${parseFloat(item.total_inc_tax || item.price_inc_tax || '0').toFixed(2)}</td>
                              </tr>
                            ))}
                            {parseFloat(log.shippingCostIncTax || '0') > 0 && (
                              <tr className="bg-muted/20">
                                <td className="px-4 py-2.5 font-mono text-xs">
                                  <span className="bg-muted px-1.5 py-0.5 rounded border">SHIPPING</span>
                                </td>
                                <td className="px-4 py-2.5 text-foreground font-medium">Shipping</td>
                                <td className="px-4 py-2.5 text-right">1</td>
                                <td className="px-4 py-2.5 text-right font-medium">${parseFloat(log.shippingCostIncTax).toFixed(2)}</td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground">No item details available</p>
                    )}
                  </div>
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        )}
      </CardContent>

      <AlertDialog open={deleteConfirmId !== null} onOpenChange={(open) => { if (!open) setDeleteConfirmId(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Log Entry</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove this sync log entry. The order itself will not be affected.
              Are you sure you want to continue?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => deleteConfirmId !== null && deleteSyncLogMutation.mutate(deleteConfirmId)}
              disabled={deleteSyncLogMutation.isPending}
            >
              {deleteSyncLogMutation.isPending ? (
                <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Deleting...</>
              ) : (
                <><Trash2 className="w-4 h-4 mr-2" />Delete</>
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}