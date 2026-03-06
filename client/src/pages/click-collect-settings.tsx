import { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useToast } from '@/hooks/use-toast';
import { apiRequest, queryClient } from '@/lib/queryClient';
import { Settings, MessageSquare, ArrowLeft, Save, Zap, ArrowRightLeft, Loader2, RefreshCw } from 'lucide-react';
import { Link } from 'wouter';
import { Switch } from '@/components/ui/switch';

interface SMSTemplate {
  id: number;
  name: string;
  dayOffset: number;
  triggerStatus: string;
  delayAmount: number;
  delayUnit: string;
  content: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

interface AutomationRule {
  id: number;
  ruleKey: string;
  name: string;
  description: string | null;
  enabled: boolean;
  config: Record<string, any> | null;
  createdAt: string;
  updatedAt: string;
}

const STATUS_OPTIONS = [
  { value: 'ready_for_collection', label: 'Ready for Collection' },
  { value: 'collected', label: 'Collected' },
  { value: 'overdue', label: 'Overdue' },
];

const DELAY_UNIT_OPTIONS = [
  { value: 'minutes', label: 'Minutes' },
  { value: 'hours', label: 'Hours' },
  { value: 'days', label: 'Days' },
];

export default function ClickCollectSettings() {
  const { toast } = useToast();
  const [editingTemplate, setEditingTemplate] = useState<SMSTemplate | null>(null);
  const [formData, setFormData] = useState({
    name: '',
    triggerStatus: 'ready_for_collection',
    delayAmount: 0,
    delayUnit: 'days',
    content: '',
    isActive: true,
  });

  const { data: templates = [], isLoading } = useQuery<SMSTemplate[]>({
    queryKey: ['/api/click-collect/sms-templates'],
  });

  const { data: smsEnabledSetting, isLoading: isLoadingSettings } = useQuery({
    queryKey: ['/api/click-collect/sms-enabled'],
    select: (data: any) => data?.enabled ?? true,
  });

  const { data: automationRules = [], isLoading: isLoadingRules } = useQuery<AutomationRule[]>({
    queryKey: ['/api/click-collect/automation-rules'],
  });

  const toggleRuleMutation = useMutation({
    mutationFn: async ({ id, enabled }: { id: number; enabled: boolean }) => {
      return apiRequest('PUT', `/api/click-collect/automation-rules/${id}`, { enabled });
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['/api/click-collect/automation-rules'] });
      toast({
        title: variables.enabled ? 'Automation rule enabled' : 'Automation rule disabled',
      });
    },
    onError: (error: any) => {
      toast({
        title: 'Failed to update automation rule',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  const syncAllBCStatusMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest('POST', '/api/click-collect/sync-all-bc-status', {});
      return res.json();
    },
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ['/api/click-collect/orders'] });
      queryClient.invalidateQueries({ queryKey: ['/api/click-collect/order-details'] });
      const updated = data.synced ?? 0;
      const checked = data.checked ?? 0;
      toast({
        title: 'BC status sync complete',
        description: `${updated} order${updated !== 1 ? 's' : ''} updated, ${checked - updated} already current`,
      });
    },
    onError: (error: any) => {
      toast({
        title: 'Sync failed',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  const saveTemplateMutation = useMutation({
    mutationFn: async (data: any) => {
      if (editingTemplate) {
        return apiRequest('PATCH', `/api/click-collect/sms-templates/${editingTemplate.id}`, data);
      } else {
        return apiRequest('POST', '/api/click-collect/sms-templates', data);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/click-collect/sms-templates'] });
      toast({
        title: editingTemplate ? 'Template updated successfully' : 'Template created successfully',
      });
      resetForm();
    },
    onError: (error: any) => {
      toast({
        title: 'Failed to save template',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  const toggleSMSMutation = useMutation({
    mutationFn: async (enabled: boolean) => {
      return apiRequest('POST', '/api/click-collect/sms-enabled', { enabled });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/click-collect/sms-enabled'] });
      toast({
        title: smsEnabledSetting ? 'SMS notifications disabled' : 'SMS notifications enabled',
      });
    },
    onError: (error: any) => {
      toast({
        title: 'Failed to update SMS settings',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  const deleteTemplateMutation = useMutation({
    mutationFn: async (id: number) => {
      return apiRequest('DELETE', `/api/click-collect/sms-templates/${id}`, {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/click-collect/sms-templates'] });
      toast({ title: 'Template deleted successfully' });
    },
    onError: (error: any) => {
      toast({
        title: 'Failed to delete template',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  const toggleTemplateMutation = useMutation({
    mutationFn: async ({ id, isActive }: { id: number; isActive: boolean }) => {
      return apiRequest('PATCH', `/api/click-collect/sms-templates/${id}`, { isActive });
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['/api/click-collect/sms-templates'] });
      toast({
        title: variables.isActive ? 'Template enabled' : 'Template disabled',
      });
    },
    onError: (error: any) => {
      toast({
        title: 'Failed to update template',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  const handleEdit = (template: SMSTemplate) => {
    setEditingTemplate(template);
    setFormData({
      name: template.name,
      triggerStatus: template.triggerStatus || 'ready_for_collection',
      delayAmount: template.delayAmount ?? template.dayOffset ?? 0,
      delayUnit: template.delayUnit || 'days',
      content: template.content,
      isActive: template.isActive,
    });
  };

  const resetForm = () => {
    setEditingTemplate(null);
    setFormData({
      name: '',
      triggerStatus: 'ready_for_collection',
      delayAmount: 0,
      delayUnit: 'days',
      content: '',
      isActive: true,
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    saveTemplateMutation.mutate(formData);
  };

  const formatTriggerRule = (template: SMSTemplate) => {
    const status = STATUS_OPTIONS.find(s => s.value === template.triggerStatus)?.label || template.triggerStatus;
    const amount = template.delayAmount ?? template.dayOffset ?? 0;
    const unit = template.delayUnit || 'days';
    
    if (amount === 0) {
      return `Immediately when ${status}`;
    }
    return `${amount} ${unit} after ${status}`;
  };

  return (
    <div className="container mx-auto p-6">
      <div className="mb-6">
        <div className="flex items-center gap-4 mb-4">
          <Link href="/click-collect">
            <Button variant="ghost" size="sm">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back to Management
            </Button>
          </Link>
        </div>
        <h1 className="text-3xl font-bold flex items-center gap-2">
          <Settings className="h-8 w-8 text-blue-600" />
          Click & Collect Settings
        </h1>
        <p className="text-gray-600 mt-2">Configure automation rules and SMS reminder templates</p>
      </div>

      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="flex items-center justify-between">
            <span className="flex items-center gap-2">
              <MessageSquare className={`h-5 w-5 ${smsEnabledSetting ? 'text-green-600' : 'text-gray-400'}`} />
              SMS Notifications
            </span>
            <div className="flex items-center gap-3">
              <Label htmlFor="sms-toggle" className="text-sm font-normal cursor-pointer">
                {smsEnabledSetting ? 'Enabled' : 'Disabled'}
              </Label>
              <div
                className="relative inline-flex h-6 w-11 items-center rounded-full cursor-pointer"
                style={{
                  backgroundColor: smsEnabledSetting ? 'hsl(142, 76%, 36%)' : 'hsl(0, 0%, 80%)',
                }}
                onClick={() => toggleSMSMutation.mutate(!smsEnabledSetting)}
                data-testid="switch-sms-enabled"
              >
                <span
                  className="inline-block h-4 w-4 transform rounded-full bg-white transition"
                  style={{
                    transform: smsEnabledSetting ? 'translateX(26px)' : 'translateX(4px)',
                  }}
                />
              </div>
            </div>
          </CardTitle>
          <CardDescription>
            {smsEnabledSetting
              ? 'Master switch is ON. Individual templates below can be enabled/disabled separately.'
              : 'Master switch is OFF. All SMS notifications are paused regardless of individual template settings.'}
          </CardDescription>
        </CardHeader>
      </Card>

      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Zap className="h-5 w-5 text-amber-500" />
            Automation Rules
          </CardTitle>
          <CardDescription>
            Automatically sync order statuses between OSCAR and BigCommerce when Click & Collect orders are updated.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoadingRules ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
            </div>
          ) : automationRules.length === 0 ? (
            <p className="text-center py-4 text-gray-500">No automation rules configured</p>
          ) : (
            <div className="space-y-4">
              {automationRules.map((rule) => (
                <div
                  key={rule.id}
                  className={`flex items-start justify-between p-4 rounded-lg border ${
                    rule.enabled ? 'border-green-200 bg-green-50' : 'border-gray-200 bg-gray-50'
                  }`}
                >
                  <div className="flex-1 mr-4">
                    <div className="flex items-center gap-2 mb-1">
                      <ArrowRightLeft className={`h-4 w-4 ${rule.enabled ? 'text-green-600' : 'text-gray-400'}`} />
                      <span className="font-medium text-sm">{rule.name}</span>
                    </div>
                    <p className="text-sm text-gray-600 ml-6">{rule.description}</p>
                  </div>
                  <div className="flex items-center gap-3 pt-1">
                    <span className="text-xs font-medium text-gray-500">
                      {rule.enabled ? 'ON' : 'OFF'}
                    </span>
                    <Switch
                      checked={rule.enabled}
                      onCheckedChange={(checked) => toggleRuleMutation.mutate({ id: rule.id, enabled: checked })}
                      disabled={toggleRuleMutation.isPending}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
          <div className="mt-6 pt-4 border-t border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-700">Manual BC Status Sync</p>
                <p className="text-xs text-gray-500 mt-0.5">
                  Force-fetch the latest status from BigCommerce for all active orders and apply any pending updates now, without waiting for the hourly sync.
                </p>
              </div>
              <Button
                variant="outline"
                onClick={() => syncAllBCStatusMutation.mutate()}
                disabled={syncAllBCStatusMutation.isPending}
                className="ml-4 bg-yellow-50 hover:bg-yellow-100 border-yellow-300 text-yellow-700 shrink-0"
              >
                {syncAllBCStatusMutation.isPending ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4 mr-2" />
                )}
                {syncAllBCStatusMutation.isPending ? 'Syncing...' : 'Sync BC Status Now'}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>{editingTemplate ? 'Edit Template' : 'Create New Template'}</CardTitle>
            <CardDescription>
              Configure when and how SMS messages are sent based on order status and timing rules.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <Label htmlFor="name">Template Name</Label>
                <Input
                  id="name"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g., Review Request"
                  required
                  data-testid="input-template-name"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="triggerStatus">Trigger When Status Is</Label>
                  <Select
                    value={formData.triggerStatus}
                    onValueChange={(value) => setFormData({ ...formData, triggerStatus: value })}
                  >
                    <SelectTrigger id="triggerStatus" data-testid="select-trigger-status">
                      <SelectValue placeholder="Select status" />
                    </SelectTrigger>
                    <SelectContent>
                      {STATUS_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label htmlFor="delayUnit">Delay Unit</Label>
                  <Select
                    value={formData.delayUnit}
                    onValueChange={(value) => setFormData({ ...formData, delayUnit: value })}
                  >
                    <SelectTrigger id="delayUnit" data-testid="select-delay-unit">
                      <SelectValue placeholder="Select unit" />
                    </SelectTrigger>
                    <SelectContent>
                      {DELAY_UNIT_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div>
                <Label htmlFor="delayAmount">Delay Amount</Label>
                <Input
                  id="delayAmount"
                  type="number"
                  min="0"
                  value={formData.delayAmount}
                  onChange={(e) => setFormData({ ...formData, delayAmount: parseInt(e.target.value) || 0 })}
                  placeholder="0 = immediate"
                  required
                  data-testid="input-delay-amount"
                />
                <p className="text-xs text-gray-500 mt-1">
                  0 = send immediately when status changes. Example: 2 hours after "Collected" for review requests.
                </p>
              </div>

              <div>
                <Label htmlFor="content">Message Content</Label>
                <Textarea
                  id="content"
                  value={formData.content}
                  onChange={(e) => setFormData({ ...formData, content: e.target.value })}
                  placeholder="Your order #{orderNumber} is ready for collection..."
                  rows={6}
                  required
                  data-testid="textarea-template-content"
                />
                <p className="text-xs text-gray-500 mt-1">
                  Use placeholders: {'{orderNumber}'}, {'{customerName}'}, {'{location}'}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="isActive"
                  checked={formData.isActive}
                  onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                  className="rounded"
                  data-testid="checkbox-is-active"
                />
                <Label htmlFor="isActive">Active (send automatically)</Label>
              </div>

              <div className="flex gap-2">
                <Button type="submit" disabled={saveTemplateMutation.isPending} data-testid="button-save-template">
                  <Save className="h-4 w-4 mr-2" />
                  {editingTemplate ? 'Update Template' : 'Create Template'}
                </Button>
                {editingTemplate && (
                  <Button type="button" variant="outline" onClick={resetForm} data-testid="button-cancel-edit">
                    Cancel
                  </Button>
                )}
              </div>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>SMS Templates ({templates.length})</CardTitle>
            <CardDescription>Manage automated SMS templates with trigger rules</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <p className="text-center py-8 text-gray-500">Loading templates...</p>
            ) : templates.length === 0 ? (
              <div className="text-center py-8 text-gray-500">
                <MessageSquare className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p>No templates configured</p>
                <p className="text-sm mt-2">Create your first template to enable automated reminders</p>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Trigger Rule</TableHead>
                    <TableHead>Enabled</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {templates.map((template) => (
                    <TableRow key={template.id}>
                      <TableCell className="font-medium">{template.name}</TableCell>
                      <TableCell className="text-sm text-gray-600">
                        {formatTriggerRule(template)}
                      </TableCell>
                      <TableCell>
                        <div
                          className="relative inline-flex h-5 w-9 items-center rounded-full cursor-pointer"
                          style={{
                            backgroundColor: template.isActive ? 'hsl(142, 76%, 36%)' : 'hsl(0, 0%, 80%)',
                          }}
                          onClick={() => toggleTemplateMutation.mutate({ id: template.id, isActive: !template.isActive })}
                          data-testid={`switch-template-active-${template.id}`}
                        >
                          <span
                            className="inline-block h-3.5 w-3.5 transform rounded-full bg-white transition"
                            style={{
                              transform: template.isActive ? 'translateX(18px)' : 'translateX(3px)',
                            }}
                          />
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleEdit(template)}
                            data-testid={`button-edit-${template.id}`}
                          >
                            Edit
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              if (confirm('Are you sure you want to delete this template?')) {
                                deleteTemplateMutation.mutate(template.id);
                              }
                            }}
                            disabled={deleteTemplateMutation.isPending}
                            data-testid={`button-delete-${template.id}`}
                          >
                            Delete
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>How SMS Trigger Rules Work</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-gray-600">
          <p>
            • Each template has a <strong>trigger status</strong> and a <strong>delay</strong> that determines when it sends
          </p>
          <p>
            • <strong>Ready for Collection</strong>: Use for pickup reminders (e.g., 0 days = immediate, 5 days = first reminder)
          </p>
          <p>
            • <strong>Collected</strong>: Use for post-pickup messages (e.g., 2 hours after pickup for review requests)
          </p>
          <p>
            • <strong>Overdue</strong>: Use for urgent reminders when orders exceed 28 days
          </p>
          <p>
            • The scheduler runs every 30 minutes to check for templates that need to be sent
          </p>
          <p>
            • Each template can only be sent once per order (tracked automatically)
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
