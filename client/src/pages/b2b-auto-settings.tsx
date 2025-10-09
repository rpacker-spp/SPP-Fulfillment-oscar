import { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Link } from "wouter";
import { ArrowLeft, Settings, Save, AlertCircle, CheckCircle2, XCircle, Clock, Mail } from "lucide-react";
import { format } from "date-fns";

interface B2bAutomationSettings {
  id?: number;
  enabled: boolean;
  shippingRuleType: 'cheapest' | 'preferred_carrier' | 'fastest';
  preferredCarriers?: string[];
  excludedMethods?: string[];
  maxShippingCost?: string;
  autoEmailEnabled: boolean;
  notificationEmail: string;
}

interface AutomationLog {
  id: number;
  quoteId: string;
  bcQuoteId?: string;
  status: 'success' | 'failed' | 'skipped' | 'manual_required';
  triggerSource?: string;
  shippingMethodSelected?: string;
  shippingCost?: string;
  errorMessage?: string;
  notificationSent: boolean;
  processedAt: string;
  processingTimeMs?: number;
}

export default function B2BAutoSettings() {
  const { toast } = useToast();
  const [settings, setSettings] = useState<B2bAutomationSettings>({
    enabled: false,
    shippingRuleType: 'cheapest',
    excludedMethods: ['click_and_collect'],
    autoEmailEnabled: true,
    notificationEmail: 'quotes@superpharmacyplus.com.au',
  });
  
  const [excludedMethodInput, setExcludedMethodInput] = useState('');
  const [preferredCarrierInput, setPreferredCarrierInput] = useState('');

  // Fetch current settings
  const { data: fetchedSettings, isLoading: loadingSettings } = useQuery({
    queryKey: ['/api/admin/b2b-auto-settings'],
    enabled: true,
  });

  // Fetch automation logs
  const { data: automationLogs, isLoading: loadingLogs } = useQuery<AutomationLog[]>({
    queryKey: ['/api/admin/b2b-auto-logs'],
    queryOptions: {
      refetchInterval: 30000, // Refresh every 30 seconds
    }
  });

  // Update settings mutation
  const updateSettingsMutation = useMutation({
    mutationFn: (newSettings: B2bAutomationSettings) => 
      apiRequest('/api/admin/b2b-auto-settings', 'PUT', newSettings),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/admin/b2b-auto-settings'] });
      toast({
        title: "Settings saved",
        description: "B2B automation settings have been updated successfully.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update settings",
        variant: "destructive",
      });
    },
  });

  // Update local state when settings are fetched
  useEffect(() => {
    if (fetchedSettings) {
      setSettings(fetchedSettings);
    }
  }, [fetchedSettings]);

  const handleSave = () => {
    updateSettingsMutation.mutate(settings);
  };

  const addExcludedMethod = () => {
    if (excludedMethodInput.trim()) {
      setSettings({
        ...settings,
        excludedMethods: [...(settings.excludedMethods || []), excludedMethodInput.trim()],
      });
      setExcludedMethodInput('');
    }
  };

  const removeExcludedMethod = (method: string) => {
    setSettings({
      ...settings,
      excludedMethods: settings.excludedMethods?.filter(m => m !== method),
    });
  };

  const addPreferredCarrier = () => {
    if (preferredCarrierInput.trim()) {
      setSettings({
        ...settings,
        preferredCarriers: [...(settings.preferredCarriers || []), preferredCarrierInput.trim()],
      });
      setPreferredCarrierInput('');
    }
  };

  const removePreferredCarrier = (carrier: string) => {
    setSettings({
      ...settings,
      preferredCarriers: settings.preferredCarriers?.filter(c => c !== carrier),
    });
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'success':
        return <CheckCircle2 className="h-4 w-4 text-green-600" />;
      case 'failed':
        return <XCircle className="h-4 w-4 text-red-600" />;
      case 'skipped':
        return <Clock className="h-4 w-4 text-gray-500" />;
      case 'manual_required':
        return <AlertCircle className="h-4 w-4 text-yellow-600" />;
      default:
        return null;
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'success':
        return <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">Success</Badge>;
      case 'failed':
        return <Badge variant="outline" className="bg-red-50 text-red-700 border-red-200">Failed</Badge>;
      case 'skipped':
        return <Badge variant="outline" className="bg-gray-50 text-gray-700 border-gray-200">Skipped</Badge>;
      case 'manual_required':
        return <Badge variant="outline" className="bg-yellow-50 text-yellow-700 border-yellow-200">Manual Required</Badge>;
      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-8">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="mb-6">
          <Link href="/admin-tools">
            <Button variant="ghost" size="sm">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to Admin Tools
            </Button>
          </Link>
        </div>

        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2 flex items-center">
            <Settings className="mr-3 h-8 w-8 text-cyan-600" />
            B2B Auto Settings
          </h1>
          <p className="text-gray-600">Configure automated quote processing for storefront-created B2B quotes</p>
        </div>

        <Tabs defaultValue="settings" className="space-y-6">
          <TabsList className="grid w-full max-w-md grid-cols-2">
            <TabsTrigger value="settings">Settings</TabsTrigger>
            <TabsTrigger value="logs">Activity Logs</TabsTrigger>
          </TabsList>

          <TabsContent value="settings">
            <Card>
              <CardHeader>
                <CardTitle>Automation Configuration</CardTitle>
                <CardDescription>
                  Configure how quotes are automatically processed when created on the storefront
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Enable/Disable Toggle */}
                <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                  <div className="space-y-0.5">
                    <Label htmlFor="automation-enabled" className="text-base">
                      Enable Automation
                    </Label>
                    <p className="text-sm text-gray-600">
                      Automatically process quotes created by customers on the storefront
                    </p>
                  </div>
                  <Switch
                    id="automation-enabled"
                    checked={settings.enabled}
                    onCheckedChange={(checked) => setSettings({ ...settings, enabled: checked })}
                    data-testid="toggle-automation"
                  />
                </div>

                {/* Shipping Rule Type */}
                <div className="space-y-2">
                  <Label htmlFor="shipping-rule">Shipping Selection Rule</Label>
                  <Select
                    value={settings.shippingRuleType}
                    onValueChange={(value: any) => setSettings({ ...settings, shippingRuleType: value })}
                  >
                    <SelectTrigger id="shipping-rule" data-testid="select-shipping-rule">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="cheapest">Cheapest Overall</SelectItem>
                      <SelectItem value="preferred_carrier">Preferred Carrier (Cheapest)</SelectItem>
                      <SelectItem value="fastest">Fastest Delivery</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-sm text-gray-600">
                    How to select the shipping method when multiple options are available
                  </p>
                </div>

                {/* Preferred Carriers (only show if rule type is preferred_carrier) */}
                {settings.shippingRuleType === 'preferred_carrier' && (
                  <div className="space-y-2">
                    <Label htmlFor="preferred-carriers">Preferred Carriers</Label>
                    <div className="flex gap-2">
                      <Input
                        id="preferred-carriers"
                        placeholder="e.g., Australia Post, DHL"
                        value={preferredCarrierInput}
                        onChange={(e) => setPreferredCarrierInput(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addPreferredCarrier())}
                        data-testid="input-preferred-carrier"
                      />
                      <Button onClick={addPreferredCarrier} size="sm">Add</Button>
                    </div>
                    <div className="flex flex-wrap gap-2 mt-2">
                      {settings.preferredCarriers?.map((carrier) => (
                        <Badge key={carrier} variant="secondary" className="cursor-pointer" onClick={() => removePreferredCarrier(carrier)}>
                          {carrier} ×
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}

                {/* Excluded Methods */}
                <div className="space-y-2">
                  <Label htmlFor="excluded-methods">Excluded Methods</Label>
                  <div className="flex gap-2">
                    <Input
                      id="excluded-methods"
                      placeholder="e.g., click_and_collect, pickup"
                      value={excludedMethodInput}
                      onChange={(e) => setExcludedMethodInput(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addExcludedMethod())}
                      data-testid="input-excluded-method"
                    />
                    <Button onClick={addExcludedMethod} size="sm">Add</Button>
                  </div>
                  <div className="flex flex-wrap gap-2 mt-2">
                    {settings.excludedMethods?.map((method) => (
                      <Badge key={method} variant="secondary" className="cursor-pointer bg-[#7d464661]" onClick={() => removeExcludedMethod(method)}>
                        {method} ×
                      </Badge>
                    ))}
                  </div>
                  <p className="text-sm text-gray-600">
                    Shipping methods containing these keywords will never be selected
                  </p>
                </div>

                {/* Max Shipping Cost */}
                <div className="space-y-2">
                  <Label htmlFor="max-cost">Maximum Shipping Cost (Optional)</Label>
                  <Input
                    id="max-cost"
                    type="number"
                    placeholder="e.g., 50.00"
                    value={settings.maxShippingCost || ''}
                    onChange={(e) => setSettings({ ...settings, maxShippingCost: e.target.value })}
                    data-testid="input-max-shipping-cost"
                  />
                  <p className="text-sm text-gray-600">
                    Leave blank for no limit. Only shipping options below this cost will be considered.
                  </p>
                </div>

                {/* Auto Email Toggle */}
                <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                  <div className="space-y-0.5">
                    <Label htmlFor="auto-email" className="text-base">
                      Auto-Send Quote Email
                    </Label>
                    <p className="text-sm text-gray-600">
                      Automatically email the quote to the customer after processing
                    </p>
                  </div>
                  <Switch
                    id="auto-email"
                    checked={settings.autoEmailEnabled}
                    onCheckedChange={(checked) => setSettings({ ...settings, autoEmailEnabled: checked })}
                    data-testid="toggle-auto-email"
                  />
                </div>

                {/* Notification Email */}
                <div className="space-y-2">
                  <Label htmlFor="notification-email">Notification Email</Label>
                  <Input
                    id="notification-email"
                    type="email"
                    placeholder="quotes@example.com"
                    value={settings.notificationEmail}
                    onChange={(e) => setSettings({ ...settings, notificationEmail: e.target.value })}
                    data-testid="input-notification-email"
                  />
                  <p className="text-sm text-gray-600">
                    Email address to notify when manual intervention is required (e.g., no shipping rates available)
                  </p>
                </div>

                {/* Save Button */}
                <div className="flex justify-end pt-4">
                  <Button 
                    onClick={handleSave} 
                    disabled={updateSettingsMutation.isPending}
                    data-testid="button-save-settings"
                  >
                    <Save className="mr-2 h-4 w-4" />
                    {updateSettingsMutation.isPending ? 'Saving...' : 'Save Settings'}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="logs">
            <Card>
              <CardHeader>
                <CardTitle>Automation Activity Log</CardTitle>
                <CardDescription>
                  Recent quote automation processing history
                </CardDescription>
              </CardHeader>
              <CardContent>
                {loadingLogs ? (
                  <div className="text-center py-8 text-gray-500">Loading logs...</div>
                ) : automationLogs && automationLogs.length > 0 ? (
                  <div className="space-y-3">
                    {automationLogs.map((log) => (
                      <div key={log.id} className="border rounded-lg p-4 space-y-2">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            {getStatusIcon(log.status)}
                            <span className="font-medium">Quote #{log.bcQuoteId || log.quoteId}</span>
                            {getStatusBadge(log.status)}
                          </div>
                          <span className="text-sm text-gray-500">
                            {format(new Date(log.processedAt), 'MMM d, yyyy h:mm a')}
                          </span>
                        </div>
                        
                        {log.shippingMethodSelected && (
                          <div className="text-sm text-gray-600">
                            <strong>Shipping:</strong> {log.shippingMethodSelected} 
                            {log.shippingCost && ` - $${log.shippingCost}`}
                          </div>
                        )}
                        
                        {log.errorMessage && (
                          <div className="text-sm text-red-600 bg-red-50 p-2 rounded">
                            {log.errorMessage}
                          </div>
                        )}
                        
                        {log.notificationSent && (
                          <div className="flex items-center gap-1 text-sm text-gray-600">
                            <Mail className="h-3 w-3" />
                            Notification email sent
                          </div>
                        )}
                        
                        {log.processingTimeMs && (
                          <div className="text-xs text-gray-500">
                            Processing time: {log.processingTimeMs}ms
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8 text-gray-500">
                    No automation logs yet. Logs will appear here when quotes are processed.
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}