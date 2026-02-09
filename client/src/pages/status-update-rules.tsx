import { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { apiRequest, queryClient } from '@/lib/queryClient';
import { ArrowLeft, Clock, Zap, Package, CreditCard, RefreshCw, Loader2, CheckCircle2, XCircle, History } from 'lucide-react';
import { Link } from 'wouter';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface StatusUpdateRule {
  id: number;
  ruleKey: string;
  name: string;
  description: string | null;
  enabled: boolean;
  triggerType: string;
  sourceStatus: string;
  targetStatus: string;
  conditions: Record<string, any>;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

interface RuleLog {
  id: number;
  ruleId: number;
  ruleKey: string;
  orderId: string;
  previousStatus: string | null;
  newStatus: string;
  success: boolean;
  errorMessage: string | null;
  details: Record<string, any> | null;
  executedAt: string;
}

function getRuleIcon(ruleKey: string) {
  switch (ruleKey) {
    case 'express_post_dispatch': return Package;
    case 'standard_dispatch': return Clock;
    case 'purchase_order_confirm': return CreditCard;
    default: return Zap;
  }
}

function getRuleColor(ruleKey: string) {
  switch (ruleKey) {
    case 'express_post_dispatch': return 'text-orange-600';
    case 'standard_dispatch': return 'text-blue-600';
    case 'purchase_order_confirm': return 'text-green-600';
    default: return 'text-purple-600';
  }
}

function formatConditions(conditions: Record<string, any>): string[] {
  const items: string[] = [];

  if (conditions.shippingMethodContains) {
    items.push(`Shipping contains: "${conditions.shippingMethodContains}"`);
  }
  if (conditions.shippingMethodNotContains) {
    items.push(`Shipping excludes: "${conditions.shippingMethodNotContains}"`);
  }
  if (conditions.paymentMethod) {
    const methods = Array.isArray(conditions.paymentMethod)
      ? conditions.paymentMethod.join(' / ')
      : conditions.paymentMethod;
    items.push(`Payment method: "${methods}"`);
  }
  if (conditions.orderDaysFilter?.length > 0) {
    items.push(`Order days: ${conditions.orderDaysFilter.join(', ')}`);
  }
  if (conditions.businessDayDelay !== undefined) {
    items.push(`Delay: ${conditions.businessDayDelay} business day(s)`);
  }
  if (conditions.triggerTimeHour !== undefined) {
    const hour = conditions.triggerTimeHour;
    const ampm = hour >= 12 ? 'PM' : 'AM';
    const displayHour = hour > 12 ? hour - 12 : hour;
    items.push(`Trigger time: ${displayHour}:00 ${ampm} AEST`);
  }
  if (conditions.excludeStatuses?.length > 0) {
    items.push(`Skip if status: ${conditions.excludeStatuses.join(', ')}`);
  }
  if (conditions.excludePreviousStatuses?.length > 0) {
    items.push(`Skip if previously: ${conditions.excludePreviousStatuses.join(', ')}`);
  }

  return items;
}

export default function StatusUpdateRules() {
  const { toast } = useToast();
  const [logFilter, setLogFilter] = useState<string>('all');

  const { data: rules = [], isLoading } = useQuery<StatusUpdateRule[]>({
    queryKey: ['/api/status-update-rules'],
  });

  const { data: logs = [], isLoading: isLoadingLogs } = useQuery<RuleLog[]>({
    queryKey: ['/api/status-update-rules/logs', logFilter],
    queryFn: async () => {
      const params = new URLSearchParams({ limit: '50' });
      if (logFilter !== 'all') {
        const rule = rules.find(r => r.ruleKey === logFilter);
        if (rule) params.set('ruleId', rule.id.toString());
      }
      const res = await fetch(`/api/status-update-rules/logs?${params}`);
      if (!res.ok) throw new Error('Failed to fetch logs');
      return res.json();
    },
    enabled: rules.length > 0 || logFilter === 'all',
  });

  const toggleRuleMutation = useMutation({
    mutationFn: async ({ id, enabled }: { id: number; enabled: boolean }) => {
      return apiRequest('PUT', `/api/status-update-rules/${id}`, { enabled });
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['/api/status-update-rules'] });
      toast({
        title: variables.enabled ? 'Rule enabled' : 'Rule disabled',
      });
    },
    onError: (error: any) => {
      toast({
        title: 'Failed to update rule',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  const evaluateMutation = useMutation({
    mutationFn: async () => {
      return apiRequest('POST', '/api/status-update-rules/evaluate', {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/status-update-rules/logs'] });
      toast({ title: 'Rules evaluated successfully' });
    },
    onError: (error: any) => {
      toast({
        title: 'Evaluation failed',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-8">
      <div className="max-w-6xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 mb-1">Status Update Rules</h1>
            <p className="text-gray-600">Automated order status management based on time delays and trigger events</p>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => evaluateMutation.mutate()}
              disabled={evaluateMutation.isPending}
            >
              {evaluateMutation.isPending ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4 mr-2" />
              )}
              Run Now
            </Button>
            <Link href="/admin-tools">
              <Button variant="ghost">
                <ArrowLeft className="h-4 w-4 mr-2" />
                Back
              </Button>
            </Link>
          </div>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
          </div>
        ) : (
          <div className="space-y-4 mb-8">
            {rules.map((rule) => {
              const IconComponent = getRuleIcon(rule.ruleKey);
              const iconColor = getRuleColor(rule.ruleKey);
              const conditionItems = formatConditions(rule.conditions);

              return (
                <Card key={rule.id} className={`border-l-4 ${rule.enabled ? 'border-l-green-500' : 'border-l-gray-300'}`}>
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className={`p-2 rounded-lg ${rule.enabled ? 'bg-green-50' : 'bg-gray-100'}`}>
                          <IconComponent className={`h-5 w-5 ${rule.enabled ? iconColor : 'text-gray-400'}`} />
                        </div>
                        <div>
                          <CardTitle className="text-lg flex items-center gap-2">
                            {rule.name}
                            <Badge variant={rule.triggerType === 'webhook' ? 'default' : rule.triggerType === 'both' ? 'secondary' : 'outline'}>
                              {rule.triggerType === 'webhook' ? 'Webhook' : rule.triggerType === 'both' ? 'Both' : 'Scheduled'}
                            </Badge>
                          </CardTitle>
                          <CardDescription className="mt-1">{rule.description}</CardDescription>
                        </div>
                      </div>
                      <Switch
                        checked={rule.enabled}
                        onCheckedChange={(checked) => toggleRuleMutation.mutate({ id: rule.id, enabled: checked })}
                        disabled={toggleRuleMutation.isPending}
                      />
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="flex flex-wrap gap-4">
                      <div className="flex items-center gap-2 bg-blue-50 px-3 py-1.5 rounded-md text-sm">
                        <span className="font-medium text-blue-700">From:</span>
                        <span className="text-blue-600">{rule.sourceStatus}</span>
                      </div>
                      <div className="flex items-center gap-2 bg-green-50 px-3 py-1.5 rounded-md text-sm">
                        <span className="font-medium text-green-700">To:</span>
                        <span className="text-green-600">{rule.targetStatus}</span>
                      </div>
                    </div>
                    {conditionItems.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {conditionItems.map((item, idx) => (
                          <span key={idx} className="text-xs bg-gray-100 text-gray-600 px-2 py-1 rounded">
                            {item}
                          </span>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <History className="h-5 w-5 text-gray-500" />
                <CardTitle className="text-lg">Execution Log</CardTitle>
              </div>
              <Select value={logFilter} onValueChange={setLogFilter}>
                <SelectTrigger className="w-[200px]">
                  <SelectValue placeholder="Filter by rule" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Rules</SelectItem>
                  {rules.map((rule) => (
                    <SelectItem key={rule.ruleKey} value={rule.ruleKey}>
                      {rule.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </CardHeader>
          <CardContent>
            {isLoadingLogs ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin text-blue-500" />
              </div>
            ) : logs.length === 0 ? (
              <div className="text-center py-8 text-gray-500">
                No rule executions yet. Rules will execute based on their schedule or webhook triggers.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[60px]">Status</TableHead>
                      <TableHead>Rule</TableHead>
                      <TableHead>Order</TableHead>
                      <TableHead>Change</TableHead>
                      <TableHead>Details</TableHead>
                      <TableHead>Time</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {logs.map((log) => (
                      <TableRow key={log.id}>
                        <TableCell>
                          {log.success ? (
                            <CheckCircle2 className="h-4 w-4 text-green-500" />
                          ) : (
                            <XCircle className="h-4 w-4 text-red-500" />
                          )}
                        </TableCell>
                        <TableCell className="font-medium text-sm">
                          {rules.find(r => r.ruleKey === log.ruleKey)?.name || log.ruleKey}
                        </TableCell>
                        <TableCell className="font-mono text-sm">{log.orderId}</TableCell>
                        <TableCell className="text-sm">
                          <span className="text-gray-500">{log.previousStatus}</span>
                          <span className="mx-1">→</span>
                          <span className="font-medium">{log.newStatus}</span>
                        </TableCell>
                        <TableCell className="text-xs text-gray-500 max-w-[200px] truncate">
                          {log.errorMessage || log.details?.triggerReason || '-'}
                        </TableCell>
                        <TableCell className="text-xs text-gray-500 whitespace-nowrap">
                          {new Date(log.executedAt).toLocaleString('en-AU', { timeZone: 'Australia/Sydney' })}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
