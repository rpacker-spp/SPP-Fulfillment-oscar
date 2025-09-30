import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { RefreshCw, AlertCircle, CheckCircle, Clock, Package, ShoppingCart, Layers, ArrowLeft } from "lucide-react";
import { format } from "date-fns";
import { toZonedTime } from "date-fns-tz";
import { Link } from "wouter";
import { useState } from "react";

interface SyncLog {
  id: number;
  syncType: string;
  status: string;
  startedAt: string;
  completedAt: string | null;
  recordsSynced: number;
  recordsFailed: number;
  errorMessage: string | null;
  syncDetails: any;
  createdBy: string;
}

export default function SyncLogs() {
  const [isRefreshing, setIsRefreshing] = useState(false);
  const BRISBANE_TZ = 'Australia/Brisbane';

  const { data: syncHistory, isLoading, refetch } = useQuery<SyncLog[]>({
    queryKey: ['/api/admin/sync/history'],
    refetchInterval: 10000, // Refresh every 10 seconds
  });

  const formatDate = (date: string | null) => {
    if (!date) return 'N/A';
    const brisbaneTime = toZonedTime(new Date(date), BRISBANE_TZ);
    return format(brisbaneTime, 'dd/MM/yyyy HH:mm:ss');
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'running':
        return <Badge className="bg-blue-500"><RefreshCw className="w-3 h-3 mr-1 animate-spin" />Running</Badge>;
      case 'completed':
        return <Badge className="bg-green-500"><CheckCircle className="w-3 h-3 mr-1" />Completed</Badge>;
      case 'partial':
        return <Badge className="bg-yellow-500"><Clock className="w-3 h-3 mr-1" />Partial</Badge>;
      case 'failed':
        return <Badge variant="destructive"><AlertCircle className="w-3 h-3 mr-1" />Failed</Badge>;
      default:
        return <Badge variant="secondary"><Clock className="w-3 h-3 mr-1" />Pending</Badge>;
    }
  };

  const getSyncTypeIcon = (syncType: string) => {
    if (syncType.includes('product')) return <Package className="w-4 h-4" />;
    if (syncType.includes('order')) return <ShoppingCart className="w-4 h-4" />;
    if (syncType.includes('variant')) return <Layers className="w-4 h-4" />;
    return <RefreshCw className="w-4 h-4" />;
  };

  const getSyncTypeName = (syncType: string) => {
    if (syncType.includes('product')) return 'Product Sync';
    if (syncType.includes('order')) return 'Order Sync';
    if (syncType.includes('variant')) return 'Variant Sync';
    return syncType;
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await refetch();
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
    <div className="container mx-auto p-6 max-w-7xl">
      <div className="flex justify-between items-center mb-6">
        <div className="flex items-center gap-4">
          <Link href="/sync-monitor">
            <Button variant="outline" size="sm">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Monitor
            </Button>
          </Link>
          <h1 className="text-3xl font-bold">Sync History</h1>
        </div>
        <Button 
          onClick={handleRefresh} 
          variant="outline"
          disabled={isRefreshing}
        >
          <RefreshCw className={`w-4 h-4 mr-2 ${isRefreshing ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent Sync Operations</CardTitle>
          <CardDescription>
            View the history of all sync operations ({syncHistory?.length || 0} records)
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {syncHistory && syncHistory.length > 0 ? (
              syncHistory.map((log) => (
                <div 
                  key={log.id} 
                  className="flex items-center justify-between p-4 border rounded-lg hover:bg-accent/50 transition-colors"
                  data-testid={`sync-log-${log.id}`}
                >
                  <div className="flex items-center gap-4 flex-1">
                    <div className="flex items-center gap-2 min-w-[180px]">
                      {getSyncTypeIcon(log.syncType)}
                      <div>
                        <div className="font-medium">{getSyncTypeName(log.syncType)}</div>
                        <div className="text-xs text-muted-foreground">
                          {log.syncType.includes('full') ? 'Full' : log.syncType.includes('delta') ? 'Delta' : 'Gradual'}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {getStatusBadge(log.status)}
                    </div>

                    <div className="flex-1 grid grid-cols-3 gap-4 text-sm">
                      <div>
                        <div className="text-muted-foreground">Started</div>
                        <div className="font-medium">{formatDate(log.startedAt)}</div>
                      </div>
                      <div>
                        <div className="text-muted-foreground">Completed</div>
                        <div className="font-medium">{formatDate(log.completedAt)}</div>
                      </div>
                      <div>
                        <div className="text-muted-foreground">Records</div>
                        <div className="font-medium">
                          <span className="text-green-600">{log.recordsSynced}</span>
                          {log.recordsFailed > 0 && (
                            <span className="text-red-600"> / {log.recordsFailed} failed</span>
                          )}
                        </div>
                      </div>
                    </div>

                    {log.syncDetails && (
                      <div className="text-sm text-muted-foreground">
                        {log.syncDetails.progressPercentage !== undefined && (
                          <div className="text-blue-500 font-medium">
                            {Math.round(log.syncDetails.progressPercentage)}% complete
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {log.errorMessage && (
                    <div className="ml-4 max-w-xs">
                      <div className="text-xs text-red-600 truncate" title={log.errorMessage}>
                        {log.errorMessage}
                      </div>
                    </div>
                  )}
                </div>
              ))
            ) : (
              <div className="text-center py-12 text-muted-foreground">
                <Clock className="w-12 h-12 mx-auto mb-4 opacity-50" />
                <p>No sync history available</p>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
