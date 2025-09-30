import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { RefreshCw, Package, ShoppingCart, AlertCircle, CheckCircle, Clock, X, Layers } from "lucide-react";
import { format } from "date-fns";
import { toZonedTime } from "date-fns-tz";
import { Link } from "wouter";

interface SyncStatusResponse {
  products: {
    status?: string;
    completedAt?: string | null;
    recordsSynced?: number;
    recordsFailed?: number;
  } | null;
  orders: {
    status?: string;
    completedAt?: string | null;
    recordsSynced?: number;
    recordsFailed?: number;
  } | null;
  variants: {
    status?: string;
    completedAt?: string | null;
    recordsSynced?: number;
    recordsFailed?: number;
    syncDetails?: {
      progressPercentage?: number;
      lastSyncedPage?: number;
      totalPages?: number;
    };
  } | null;
  activeSyncs: Array<{
    id: number;
    syncType: string;
    startedAt: string;
    recordsSynced: number;
    recordsFailed: number;
  }>;
}

export default function SyncMonitor() {
  const [isRefreshing, setIsRefreshing] = useState(false);
  const BRISBANE_TZ = 'Australia/Brisbane';

  // Fetch sync status
  const { data: syncStatus, isLoading } = useQuery<SyncStatusResponse>({
    queryKey: ['/api/admin/sync/status'],
    refetchInterval: 5000, // Refresh every 5 seconds
  });

  // Product sync mutation
  const productSyncMutation = useMutation({
    mutationFn: async (forceFullSync: boolean) => {
      const response = await fetch('/api/admin/sync/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ forceFullSync }),
      });
      if (!response.ok) throw new Error('Failed to start product sync');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/admin/sync/status'] });
    },
  });

  // Order sync mutation
  const orderSyncMutation = useMutation({
    mutationFn: async (forceFullSync: boolean) => {
      const response = await fetch('/api/admin/sync/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ forceFullSync }),
      });
      if (!response.ok) throw new Error('Failed to start order sync');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/admin/sync/status'] });
    },
  });

  // Cancel sync mutation
  const cancelSyncMutation = useMutation({
    mutationFn: async (syncId: number) => {
      const response = await fetch(`/api/admin/sync/cancel/${syncId}`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
        },
        credentials: 'include', // Include cookies for authentication
      });
      if (!response.ok) {
        const error = await response.text();
        throw new Error(`Failed to cancel sync: ${error}`);
      }
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/admin/sync/status'] });
    },
  });

  const formatDate = (date: string | null | undefined) => {
    if (!date) return 'Never';
    const brisbaneTime = toZonedTime(new Date(date), BRISBANE_TZ);
    return format(brisbaneTime, 'dd/MM/yyyy HH:mm:ss');
  };

  const getStatusBadge = (status: string | undefined) => {
    switch (status) {
      case 'running':
        return <Badge className="bg-blue-500"><RefreshCw className="w-3 h-3 mr-1 animate-spin" />Running</Badge>;
      case 'completed':
        return <Badge className="bg-green-500"><CheckCircle className="w-3 h-3 mr-1" />Completed</Badge>;
      case 'failed':
        return <Badge variant="destructive"><AlertCircle className="w-3 h-3 mr-1" />Failed</Badge>;
      default:
        return <Badge variant="secondary"><Clock className="w-3 h-3 mr-1" />Pending</Badge>;
    }
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await queryClient.invalidateQueries({ queryKey: ['/api/admin/sync/status'] });
    setTimeout(() => setIsRefreshing(false), 1000);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <RefreshCw className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="container mx-auto p-6 max-w-6xl">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-bold">Sync Monitor</h1>
        <div className="flex gap-2">
          <Link href="/sync-logs">
            <Button variant="outline">
              <Clock className="w-4 h-4 mr-2" />
              View History
            </Button>
          </Link>
          <Button 
            onClick={handleRefresh} 
            variant="outline"
            disabled={isRefreshing}
          >
            <RefreshCw className={`w-4 h-4 mr-2 ${isRefreshing ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {/* Product Sync Card */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Package className="w-5 h-5" />
              Product Sync
            </CardTitle>
            <CardDescription>
              Synchronize product catalog with BigCommerce
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">Status</span>
                {getStatusBadge(syncStatus?.products?.status)}
              </div>
              
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Last Sync</span>
                  <span>{formatDate(syncStatus?.products?.completedAt)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Records Synced</span>
                  <span>{syncStatus?.products?.recordsSynced || 0}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Records Failed</span>
                  <span className="text-red-500">{syncStatus?.products?.recordsFailed || 0}</span>
                </div>
              </div>

              <div className="flex gap-2 pt-4">
                <Button 
                  onClick={() => productSyncMutation.mutate(false)}
                  disabled={productSyncMutation.isPending || (Array.isArray(syncStatus?.activeSyncs) && syncStatus.activeSyncs.some(s => s.syncType.includes('products')))}
                  size="sm"
                >
                  Delta Sync
                </Button>
                <Button 
                  onClick={() => productSyncMutation.mutate(true)}
                  disabled={productSyncMutation.isPending || (Array.isArray(syncStatus?.activeSyncs) && syncStatus.activeSyncs.some(s => s.syncType.includes('products')))}
                  variant="outline"
                  size="sm"
                >
                  Full Sync
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Order Sync Card */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShoppingCart className="w-5 h-5" />
              Order Sync
            </CardTitle>
            <CardDescription>
              Synchronize orders with BigCommerce
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">Status</span>
                {getStatusBadge(syncStatus?.orders?.status)}
              </div>
              
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Last Sync</span>
                  <span>{formatDate(syncStatus?.orders?.completedAt)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Records Synced</span>
                  <span>{syncStatus?.orders?.recordsSynced || 0}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Records Failed</span>
                  <span className="text-red-500">{syncStatus?.orders?.recordsFailed || 0}</span>
                </div>
              </div>

              <div className="flex gap-2 pt-4">
                <Button 
                  onClick={() => orderSyncMutation.mutate(false)}
                  disabled={orderSyncMutation.isPending || (Array.isArray(syncStatus?.activeSyncs) && syncStatus.activeSyncs.some(s => s.syncType.includes('orders')))}
                  size="sm"
                >
                  Delta Sync
                </Button>
                <Button 
                  onClick={() => orderSyncMutation.mutate(true)}
                  disabled={orderSyncMutation.isPending || (Array.isArray(syncStatus?.activeSyncs) && syncStatus.activeSyncs.some(s => s.syncType.includes('orders')))}
                  variant="outline"
                  size="sm"
                >
                  Full Sync
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Variant Sync Card - Read Only */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Layers className="w-5 h-5" />
              Variant Sync
            </CardTitle>
            <CardDescription>
              Automated gradual sync (1 page/hour)
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">Status</span>
                {getStatusBadge(syncStatus?.variants?.status)}
              </div>
              
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Last Sync</span>
                  <span>{formatDate(syncStatus?.variants?.completedAt)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Variants Synced</span>
                  <span>{syncStatus?.variants?.recordsSynced || 0}</span>
                </div>
                {syncStatus?.variants?.syncDetails?.progressPercentage !== undefined && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Progress</span>
                    <span className="font-medium text-blue-500">
                      {Math.round(syncStatus.variants.syncDetails.progressPercentage)}%
                    </span>
                  </div>
                )}
                {syncStatus?.variants?.syncDetails?.lastSyncedPage !== undefined && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Pages Synced</span>
                    <span>
                      {syncStatus.variants.syncDetails.lastSyncedPage || 0} / {syncStatus.variants.syncDetails.totalPages || 0}
                    </span>
                  </div>
                )}
              </div>

              <div className="pt-2 border-t">
                <p className="text-xs text-muted-foreground">
                  ⏰ Automated sync runs every 60 minutes
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Active Syncs */}
      {Array.isArray(syncStatus?.activeSyncs) && syncStatus.activeSyncs.length > 0 && (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Active Syncs</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {syncStatus.activeSyncs.map((sync: any) => (
                <div key={sync.id} className="flex items-center justify-between p-3 border rounded-lg">
                  <div className="flex items-center gap-3">
                    <RefreshCw className="w-4 h-4 animate-spin text-blue-500" />
                    <div>
                      <div className="font-medium">{sync.syncType}</div>
                      <div className="text-sm text-muted-foreground">
                        Started: {formatDate(sync.startedAt)}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-sm">
                      <div>Synced: {sync.recordsSynced}</div>
                      {sync.recordsFailed > 0 && (
                        <div className="text-red-500">Failed: {sync.recordsFailed}</div>
                      )}
                    </div>
                    <Button
                      onClick={() => cancelSyncMutation.mutate(sync.id)}
                      disabled={cancelSyncMutation.isPending}
                      variant="outline"
                      size="sm"
                      className="text-red-600 hover:text-red-700"
                    >
                      <X className="w-3 h-3 mr-1" />
                      Cancel
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}