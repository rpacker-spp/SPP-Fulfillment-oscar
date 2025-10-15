import { useState, useEffect, useMemo } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Link } from "wouter";
import { ArrowLeft, Settings, Save, AlertCircle, CheckCircle2, XCircle, Clock, Mail, ChevronsUpDown, Check, Search, Filter } from "lucide-react";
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
  emailSent: boolean;
  emailSentAt?: string;
  emailError?: string;
  recipientEmail?: string;
  processedAt: string;
  processingTimeMs?: number;
}

// Available shipping methods from BigCommerce
const AVAILABLE_SHIPPING_METHODS = [
  "Ship To Store (SuperPharmacyPlus - (621 Stafford Road, STAFFORD, QLD 4053))",
  "Courier (Aramex) (Authority To Leave)",
  "Australia Post (Parcel Post (Authority To Leave))",
  "Australia Post (Express Post (Authority To Leave))",
  "Courier (Sendle) (Authority To Leave)",
];

export default function B2BAutoSettings() {
  const { toast } = useToast();
  const [settings, setSettings] = useState<B2bAutomationSettings>({
    enabled: false,
    shippingRuleType: 'cheapest',
    excludedMethods: [],
    autoEmailEnabled: true,
    notificationEmail: 'quotes@superpharmacyplus.com.au',
  });
  
  const [excludedOpen, setExcludedOpen] = useState(false);
  const [preferredOpen, setPreferredOpen] = useState(false);
  
  // Log filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  // Fetch current settings
  const { data: fetchedSettings, isLoading: loadingSettings } = useQuery({
    queryKey: ['/api/admin/b2b-auto-settings'],
    enabled: true,
  });

  // Fetch automation logs
  const { data: automationLogs, isLoading: loadingLogs } = useQuery<AutomationLog[]>({
    queryKey: ['/api/admin/b2b-auto-logs'],
    refetchInterval: 30000, // Refresh every 30 seconds
  });

  // Update settings mutation
  const updateSettingsMutation = useMutation({
    mutationFn: (newSettings: B2bAutomationSettings) => 
      apiRequest('PUT', '/api/admin/b2b-auto-settings', newSettings),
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
      setSettings(fetchedSettings as B2bAutomationSettings);
    }
  }, [fetchedSettings]);

  // Filter and search logs
  const filteredLogs = useMemo(() => {
    if (!automationLogs) return [];
    
    // First, sort by date (newest first)
    const sortedLogs = [...automationLogs].sort((a, b) => {
      return new Date(b.processedAt).getTime() - new Date(a.processedAt).getTime();
    });

    // Apply filters
    const filtered = sortedLogs.filter((log) => {
      // Status filter
      if (statusFilter !== 'all' && log.status !== statusFilter) {
        return false;
      }
      
      // Search filter (quote ID or BC quote ID)
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase().trim();
        const matchesQuoteId = log.quoteId?.toLowerCase().includes(query);
        const matchesBcQuoteId = log.bcQuoteId?.toLowerCase().includes(query);
        return matchesQuoteId || matchesBcQuoteId;
      }
      
      return true;
    });

    // Deduplicate skipped entries - keep only the most recent one per quote
    const seenSkippedQuotes = new Set<string>();
    const deduplicated = filtered.filter((log) => {
      if (log.status === 'skipped') {
        const quoteKey = log.bcQuoteId || log.quoteId;
        if (seenSkippedQuotes.has(quoteKey)) {
          return false; // Skip duplicate
        }
        seenSkippedQuotes.add(quoteKey);
        return true; // Keep first occurrence (most recent due to sorting)
      }
      return true; // Keep all non-skipped logs
    });

    return deduplicated;
  }, [automationLogs, searchQuery, statusFilter]);

  const handleSave = () => {
    updateSettingsMutation.mutate(settings);
  };

  const toggleExcludedMethod = (method: string) => {
    const current = settings.excludedMethods || [];
    const isSelected = current.includes(method);
    
    setSettings({
      ...settings,
      excludedMethods: isSelected
        ? current.filter(m => m !== method)
        : [...current, method],
    });
  };

  const togglePreferredCarrier = (carrier: string) => {
    const current = settings.preferredCarriers || [];
    const isSelected = current.includes(carrier);
    
    setSettings({
      ...settings,
      preferredCarriers: isSelected
        ? current.filter(c => c !== carrier)
        : [...current, carrier],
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
                    <Label>Preferred Carriers</Label>
                    <Popover open={preferredOpen} onOpenChange={setPreferredOpen}>
                      <PopoverTrigger asChild>
                        <Button
                          variant="outline"
                          role="combobox"
                          aria-expanded={preferredOpen}
                          className="w-full justify-between"
                          data-testid="button-select-preferred-carriers"
                        >
                          {settings.preferredCarriers && settings.preferredCarriers.length > 0
                            ? `${settings.preferredCarriers.length} carrier(s) selected`
                            : "Select preferred carriers..."}
                          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-full p-0" align="start">
                        <div className="max-h-64 overflow-y-auto p-2">
                          {AVAILABLE_SHIPPING_METHODS.map((method) => (
                            <div
                              key={method}
                              className="flex items-center space-x-2 p-2 hover:bg-gray-100 rounded cursor-pointer"
                              onClick={() => togglePreferredCarrier(method)}
                            >
                              <Checkbox
                                checked={settings.preferredCarriers?.includes(method)}
                              />
                              <label className="text-sm cursor-pointer flex-1">{method}</label>
                            </div>
                          ))}
                        </div>
                      </PopoverContent>
                    </Popover>
                    <div className="flex flex-wrap gap-2 mt-2">
                      {settings.preferredCarriers?.map((carrier) => (
                        <Badge key={carrier} variant="secondary" className="cursor-pointer" onClick={() => togglePreferredCarrier(carrier)}>
                          {carrier} ×
                        </Badge>
                      ))}
                    </div>
                    <p className="text-sm text-gray-600">
                      Priority list of carriers to select from (in order)
                    </p>
                  </div>
                )}

                {/* Excluded Methods */}
                <div className="space-y-2">
                  <Label>Excluded Methods</Label>
                  <Popover open={excludedOpen} onOpenChange={setExcludedOpen}>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        role="combobox"
                        aria-expanded={excludedOpen}
                        className="w-full justify-between"
                        data-testid="button-select-excluded-methods"
                      >
                        {settings.excludedMethods && settings.excludedMethods.length > 0
                          ? `${settings.excludedMethods.length} method(s) excluded`
                          : "Select methods to exclude..."}
                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-full p-0" align="start">
                      <div className="max-h-64 overflow-y-auto p-2">
                        {AVAILABLE_SHIPPING_METHODS.map((method) => (
                          <div
                            key={method}
                            className="flex items-center space-x-2 p-2 hover:bg-gray-100 rounded cursor-pointer"
                            onClick={() => toggleExcludedMethod(method)}
                          >
                            <Checkbox
                              checked={settings.excludedMethods?.includes(method)}
                            />
                            <label className="text-sm cursor-pointer flex-1">{method}</label>
                          </div>
                        ))}
                      </div>
                    </PopoverContent>
                  </Popover>
                  <div className="flex flex-wrap gap-2 mt-2">
                    {settings.excludedMethods?.map((method) => (
                      <Badge key={method} variant="secondary" className="cursor-pointer bg-red-100 text-red-700" onClick={() => toggleExcludedMethod(method)}>
                        {method} ×
                      </Badge>
                    ))}
                  </div>
                  <p className="text-sm text-gray-600">
                    These shipping methods will never be selected automatically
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
                  Recent quote automation processing history (newest first)
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Search and Filter Controls */}
                <div className="flex flex-col md:flex-row gap-3">
                  <div className="flex-1 relative">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                    <Input
                      placeholder="Search by Quote ID..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-10"
                      data-testid="input-search-logs"
                    />
                  </div>
                  <div className="w-full md:w-48">
                    <Select value={statusFilter} onValueChange={setStatusFilter}>
                      <SelectTrigger data-testid="select-status-filter">
                        <Filter className="h-4 w-4 mr-2" />
                        <SelectValue placeholder="Filter by status" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Statuses</SelectItem>
                        <SelectItem value="success">Success</SelectItem>
                        <SelectItem value="failed">Failed</SelectItem>
                        <SelectItem value="skipped">Skipped</SelectItem>
                        <SelectItem value="manual_required">Manual Required</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* Results count */}
                {automationLogs && automationLogs.length > 0 && (
                  <div className="text-sm text-gray-600">
                    Showing {filteredLogs.length} of {automationLogs.length} logs
                  </div>
                )}

                {/* Logs List */}
                {loadingLogs ? (
                  <div className="text-center py-8 text-gray-500">Loading logs...</div>
                ) : filteredLogs && filteredLogs.length > 0 ? (
                  <div className="space-y-3">
                    {filteredLogs.map((log) => (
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
                        
                        {log.recipientEmail && (
                          <div className="text-sm">
                            <div className="flex items-center gap-2">
                              <Mail className={`h-4 w-4 ${log.emailSent ? 'text-green-600' : 'text-gray-400'}`} />
                              <span className="text-gray-600">
                                <strong>Quote Email:</strong> {log.recipientEmail}
                              </span>
                              {log.emailSent ? (
                                <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">
                                  ✓ Sent
                                </Badge>
                              ) : (
                                <Badge variant="outline" className="bg-gray-50 text-gray-700 border-gray-200">
                                  Not Sent
                                </Badge>
                              )}
                              {log.emailSentAt && (
                                <span className="text-xs text-gray-500">
                                  {format(new Date(log.emailSentAt), 'h:mm a')}
                                </span>
                              )}
                            </div>
                            {log.emailError && (
                              <div className="text-xs text-red-600 bg-red-50 p-2 rounded mt-1 ml-6">
                                Email error: {log.emailError}
                              </div>
                            )}
                          </div>
                        )}
                        
                        {log.notificationSent && (
                          <div className="flex items-center gap-1 text-sm text-gray-600">
                            <Mail className="h-3 w-3" />
                            Manual intervention notification sent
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
                ) : automationLogs && automationLogs.length > 0 ? (
                  <div className="text-center py-8 text-gray-500">
                    No logs match your search criteria. Try adjusting your filters.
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