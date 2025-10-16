import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import {
  RefreshCw,
  Settings,
  Package,
  Users,
  TrendingUp,
  ShoppingCart,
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
  MapPin
} from "lucide-react";

interface FredSettings {
  id: number;
  environment: string;
  fredApiKey: string;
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
  usingSecrets?: boolean; // Indicates if API key is stored in Replit Secrets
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

export default function FredIntegration() {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState("overview");
  const [settings, setSettings] = useState<Partial<FredSettings>>({});
  const [searchQuery, setSearchQuery] = useState("");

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

  // Fetch sync status
  const { data: syncStatuses, refetch: refetchStatus } = useQuery({
    queryKey: ["/api/admin/fred/sync-status"],
    queryFn: async () => {
      const response = await fetch("/api/admin/fred/sync-status", {
        credentials: "include"
      });
      if (!response.ok) throw new Error("Failed to fetch sync status");
      return response.json();
    },
    refetchInterval: 10000 // Refresh every 10 seconds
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
    }
  });

  // Fetch Fred items
  const { data: fredItemsData } = useQuery({
    queryKey: ["/api/admin/fred/items", searchQuery],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (searchQuery) params.append("search", searchQuery);
      
      const response = await fetch(`/api/admin/fred/items?${params}`, {
        credentials: "include"
      });
      if (!response.ok) throw new Error("Failed to fetch items");
      return response.json();
    },
    enabled: activeTab === "items"
  });

  // Update settings mutation
  const updateSettingsMutation = useMutation({
    mutationFn: (settings: Partial<FredSettings>) =>
      apiRequest("/api/admin/fred/settings", "PUT", settings),
    onSuccess: () => {
      toast({
        title: "Success",
        description: "Fred settings updated successfully"
      });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/fred/settings"] });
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
      apiRequest("/api/admin/fred/sync/manual", "POST", { dataType }),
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

  // Test connection mutation
  const testConnectionMutation = useMutation({
    mutationFn: () =>
      apiRequest("/api/admin/fred/test-connection", "POST", {}),
    onSuccess: () => {
      toast({
        title: "Connection Successful",
        description: "Fred API connection test passed"
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Connection Failed",
        description: error.message,
        variant: "destructive"
      });
    }
  });

  // Resolve manual review mutation
  const resolveReviewMutation = useMutation({
    mutationFn: ({ id, action }: { id: number; action: string }) =>
      apiRequest(`/api/admin/fred/manual-review/${id}`, "POST", { action }),
    onSuccess: () => {
      toast({
        title: "Success",
        description: "Manual review item resolved"
      });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/fred/manual-review"] });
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
      fredItemId: string; 
      fredBarcode?: string; 
      fredHqId?: number 
    }) =>
      apiRequest("/api/admin/fred/sku-mappings", "POST", mapping),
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

  // Retry order sync mutation
  const retryOrderSyncMutation = useMutation({
    mutationFn: (orderId: string) =>
      apiRequest(`/api/admin/fred/sync-order/${orderId}`, "POST", { dryRun: false }),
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
    return new Date(dateString).toLocaleString();
  };

  const formatDuration = (ms?: number) => {
    if (!ms) return "-";
    if (ms < 1000) return `${ms}ms`;
    if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
    return `${(ms / 60000).toFixed(1)}m`;
  };

  return (
    <div className="container mx-auto p-6 max-w-7xl">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Fred POS Integration</h1>
          <p className="text-muted-foreground mt-1">
            Manage bi-directional sync between BigCommerce and Fred POS
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => testConnectionMutation.mutate()}
            disabled={testConnectionMutation.isPending}
          >
            <Activity className="w-4 h-4 mr-2" />
            Test Connection
          </Button>
          {settings.enabled ? (
            <Badge className="bg-green-500 text-white px-3 py-1">
              <CheckCircle2 className="w-4 h-4 mr-1" />
              Active
            </Badge>
          ) : (
            <Badge className="bg-gray-500 text-white px-3 py-1">
              <XCircle className="w-4 h-4 mr-1" />
              Inactive
            </Badge>
          )}
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid grid-cols-7 w-full">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="settings">Settings</TabsTrigger>
          <TabsTrigger value="items">Items</TabsTrigger>
          <TabsTrigger value="stock">Stock</TabsTrigger>
          <TabsTrigger value="orders">Orders</TabsTrigger>
          <TabsTrigger value="manual-review">
            Manual Review 
            {manualReviewQueue && manualReviewQueue.length > 0 && (
              <Badge className="ml-2 bg-red-500 text-white">{manualReviewQueue.length}</Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="logs">Logs</TabsTrigger>
        </TabsList>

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
                        Records: {syncStatuses.find((s: SyncStatus) => s.dataType === "items")?.recordCount || 0}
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
                  Stock Levels
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {syncStatuses?.find((s: SyncStatus) => s.dataType === "stock") ? (
                    <>
                      {getSyncStatusBadge(syncStatuses.find((s: SyncStatus) => s.dataType === "stock")?.syncStatus || "idle")}
                      <p className="text-sm text-muted-foreground">
                        Last sync: {formatDate(syncStatuses.find((s: SyncStatus) => s.dataType === "stock")?.lastSyncedAt)}
                      </p>
                      <p className="text-sm">
                        Updates: {syncStatuses.find((s: SyncStatus) => s.dataType === "stock")?.recordCount || 0}
                      </p>
                    </>
                  ) : (
                    <p className="text-sm text-muted-foreground">Not synced yet</p>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => manualSyncMutation.mutate("stock")}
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
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => manualSyncMutation.mutate("suppliers")}
                    disabled={manualSyncMutation.isPending}
                  >
                    <RefreshCw className="w-4 h-4 mr-1" />
                    Manual Sync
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
              <div className="grid grid-cols-2 gap-4">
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
              {fredSettings?.usingSecrets && (
                <Alert className="border-green-500 bg-green-50 dark:bg-green-950">
                  <CheckCircle2 className="h-4 w-4 text-green-600" />
                  <AlertTitle>Secure Credential Storage Enabled</AlertTitle>
                  <AlertDescription>
                    API key is securely stored in Replit Secrets (FRED_API_KEY). This is the recommended secure configuration.
                    The key is encrypted and not stored in the database.
                  </AlertDescription>
                </Alert>
              )}
              
              {!fredSettings?.usingSecrets && (
                <Alert className="border-yellow-500 bg-yellow-50 dark:bg-yellow-950">
                  <AlertTriangle className="h-4 w-4 text-yellow-600" />
                  <AlertTitle>Security Recommendation</AlertTitle>
                  <AlertDescription>
                    For optimal security, store your Fred API key in Replit Secrets instead of the database.
                    Add FRED_API_KEY as a secret in your Repl settings, then remove the key from this form.
                  </AlertDescription>
                </Alert>
              )}

              {/* Environment Settings */}
              <div className="space-y-4">
                <h3 className="text-lg font-semibold">Environment</h3>
                <div className="grid grid-cols-2 gap-4">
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
                  </div>
                  <div>
                    <Label htmlFor="apiKey">
                      Fred API Key 
                      {fredSettings?.usingSecrets && (
                        <span className="ml-2 text-xs text-green-600">(Using Replit Secrets)</span>
                      )}
                    </Label>
                    <Input
                      id="apiKey"
                      type="password"
                      value={settings.fredApiKey || ""}
                      onChange={(e) => setSettings({ ...settings, fredApiKey: e.target.value })}
                      placeholder={fredSettings?.usingSecrets ? "Stored in FRED_API_KEY secret" : "Enter Fred API Key"}
                      disabled={fredSettings?.usingSecrets}
                      className={fredSettings?.usingSecrets ? "bg-muted" : ""}
                    />
                    {fredSettings?.usingSecrets && (
                      <p className="text-xs text-muted-foreground mt-1">
                        To change, update the FRED_API_KEY secret in Replit settings
                      </p>
                    )}
                  </div>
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
                </div>

                {/* Data Sync Toggles */}
                <div className="space-y-2">
                  <h4 className="text-sm font-semibold">Data Sync Types</h4>
                  <div className="grid grid-cols-2 gap-4">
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

                {/* Timing Settings */}
                <div className="grid grid-cols-3 gap-4">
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
        </TabsContent>

        <TabsContent value="items" className="mt-6">
          <Card>
            <CardHeader>
              <div className="flex justify-between items-center">
                <div>
                  <CardTitle>Fred Items</CardTitle>
                  <CardDescription>Browse and search Fred POS product catalog</CardDescription>
                </div>
                <div className="flex gap-2">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                      className="pl-9 w-64"
                      placeholder="Search by SKU, barcode, or name..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                  </div>
                  <Button
                    variant="outline"
                    onClick={() => manualSyncMutation.mutate("items")}
                  >
                    <RefreshCw className="w-4 h-4 mr-2" />
                    Sync Items
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {fredItemsData?.items && fredItemsData.items.length > 0 ? (
                <div className="space-y-4">
                  <p className="text-sm text-muted-foreground">
                    Showing {fredItemsData.items.length} of {fredItemsData.total} items
                  </p>
                  <div className="border rounded-lg overflow-hidden">
                    <table className="w-full">
                      <thead className="bg-muted">
                        <tr>
                          <th className="px-4 py-2 text-left text-sm font-medium">Item ID</th>
                          <th className="px-4 py-2 text-left text-sm font-medium">SKU</th>
                          <th className="px-4 py-2 text-left text-sm font-medium">Barcode</th>
                          <th className="px-4 py-2 text-left text-sm font-medium">Name</th>
                          <th className="px-4 py-2 text-left text-sm font-medium">Stock</th>
                          <th className="px-4 py-2 text-left text-sm font-medium">Price</th>
                          <th className="px-4 py-2 text-left text-sm font-medium">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {fredItemsData.items.map((item: any) => (
                          <tr key={item.id} className="hover:bg-muted/50">
                            <td className="px-4 py-2 text-sm">{item.itemId}</td>
                            <td className="px-4 py-2 text-sm">{item.sku || "-"}</td>
                            <td className="px-4 py-2 text-sm font-mono">{item.barcode || "-"}</td>
                            <td className="px-4 py-2 text-sm">{item.itemName}</td>
                            <td className="px-4 py-2 text-sm">
                              {item.stockOnHand ? (
                                <Badge variant={parseFloat(item.stockOnHand) > 10 ? "default" : "destructive"}>
                                  {item.stockOnHand}
                                </Badge>
                              ) : "-"}
                            </td>
                            <td className="px-4 py-2 text-sm">
                              ${item.retailPrice || "0.00"}
                            </td>
                            <td className="px-4 py-2 text-sm">
                              <Button size="sm" variant="ghost">
                                <MapPin className="w-4 h-4 mr-1" />
                                Map SKU
                              </Button>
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
                              Date: {new Date(item.orderDate).toLocaleDateString()}
                            </p>
                          </div>
                          
                          <div className="flex gap-2">
                            <Button
                              size="sm"
                              variant="destructive"
                              onClick={() => resolveReviewMutation.mutate({ id: item.id, action: "skip" })}
                            >
                              Skip Order
                            </Button>
                          </div>
                        </div>
                        
                        {item.unmappedSkus && item.unmappedSkus.length > 0 && (
                          <div className="border-t pt-4">
                            <p className="text-sm font-semibold mb-3">SKU Mapping Required:</p>
                            <div className="space-y-3">
                              {item.unmappedSkus.map((sku: any, skuIndex: number) => (
                                <div key={skuIndex} className="bg-muted p-3 rounded">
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
                                    </div>
                                    
                                    <div className="flex gap-2">
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={async () => {
                                          // Prompt for Fred Item ID
                                          const fredItemId = prompt(`Enter Fred Item ID for SKU ${sku.sku}:`);
                                          if (fredItemId) {
                                            // Check if it's a valid Fred item
                                            const fredItem = fredItemsData?.items?.find((item: any) => 
                                              item.itemId === fredItemId || 
                                              item.barcode === fredItemId ||
                                              item.sku === fredItemId
                                            );
                                            
                                            if (fredItem || confirm("Item not found in synced data. Create mapping anyway?")) {
                                              await createSkuMappingMutation.mutateAsync({
                                                bigcommerceSku: sku.sku,
                                                fredItemId: fredItemId,
                                                fredBarcode: fredItem?.barcode,
                                                fredHqId: fredItem?.hqId
                                              });
                                              
                                              // After successful mapping, retry the order sync
                                              await retryOrderSyncMutation.mutateAsync(item.bigcommerceOrderId);
                                            }
                                          }
                                        }}
                                      >
                                        <MapPin className="w-4 h-4 mr-1" />
                                        Quick Map
                                      </Button>
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                            
                            <div className="mt-4 flex gap-2">
                              <Button
                                variant="default"
                                onClick={async () => {
                                  // Collect all mappings
                                  let allMapped = true;
                                  const mappings: any[] = [];
                                  
                                  for (const sku of item.unmappedSkus) {
                                    const fredItemId = prompt(`Map SKU ${sku.sku} to Fred Item ID:`);
                                    if (!fredItemId) {
                                      allMapped = false;
                                      break;
                                    }
                                    mappings.push({
                                      bigcommerceSku: sku.sku,
                                      fredItemId: fredItemId
                                    });
                                  }
                                  
                                  if (allMapped) {
                                    // Create all mappings
                                    for (const mapping of mappings) {
                                      await createSkuMappingMutation.mutateAsync(mapping);
                                    }
                                    
                                    // Retry the order sync
                                    await retryOrderSyncMutation.mutateAsync(item.bigcommerceOrderId);
                                  }
                                }}
                              >
                                <Edit3 className="w-4 h-4 mr-1" />
                                Map All & Retry Sync
                              </Button>
                              
                              <Button
                                variant="outline"
                                onClick={() => {
                                  // Open a modal to search Fred items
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

      </Tabs>
    </div>
  );
}