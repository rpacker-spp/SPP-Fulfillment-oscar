import { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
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
import { Settings, MessageSquare, ArrowLeft, Save, Download } from 'lucide-react';
import { Link } from 'wouter';

interface SMSTemplate {
  id: number;
  name: string;
  dayOffset: number;
  content: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export default function ClickCollectSettings() {
  const { toast } = useToast();
  const [editingTemplate, setEditingTemplate] = useState<SMSTemplate | null>(null);
  const [formData, setFormData] = useState({
    name: '',
    dayOffset: 0,
    content: '',
    isActive: true,
  });

  // Fetch SMS templates
  const { data: templates = [], isLoading } = useQuery<SMSTemplate[]>({
    queryKey: ['/api/click-collect/sms-templates'],
  });

  // Fetch SMS enabled setting
  const { data: smsEnabledSetting, isLoading: isLoadingSettings } = useQuery({
    queryKey: ['/api/click-collect/sms-enabled'],
    select: (data: any) => data?.enabled ?? true,
  });

  // Create/update template mutation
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

  // Toggle SMS enabled mutation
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

  // Delete template mutation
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

  // Backfill orders mutation
  const backfillMutation = useMutation({
    mutationFn: async (startDate: string) => {
      return apiRequest('POST', '/api/click-collect/backfill', { startDate });
    },
    onSuccess: (data: any) => {
      toast({
        title: 'Backfill complete',
        description: data.message || `Imported ${data.newOrders} Click & Collect orders`,
      });
    },
    onError: (error: any) => {
      toast({
        title: 'Backfill failed',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  const handleEdit = (template: SMSTemplate) => {
    setEditingTemplate(template);
    setFormData({
      name: template.name,
      dayOffset: template.dayOffset,
      content: template.content,
      isActive: template.isActive,
    });
  };

  const resetForm = () => {
    setEditingTemplate(null);
    setFormData({
      name: '',
      dayOffset: 0,
      content: '',
      isActive: true,
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    saveTemplateMutation.mutate(formData);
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
          Click & Collect SMS Settings
        </h1>
        <p className="text-gray-600 mt-2">Configure automated SMS reminder templates</p>
      </div>

      {/* Global SMS Toggle */}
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
              ? 'All automated SMS reminders are currently active. Toggle off to disable all notifications.'
              : 'SMS notifications are currently disabled. No automated reminders will be sent.'}
          </CardDescription>
        </CardHeader>
      </Card>

      {/* Backfill Orders */}
      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Download className="h-5 w-5 text-blue-600" />
            Import Historical Orders
          </CardTitle>
          <CardDescription>
            Import all Ship to Store / Click & Collect orders from October 22, 2025 onwards
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            onClick={() => backfillMutation.mutate('2025-10-22T00:00:00Z')}
            disabled={backfillMutation.isPending}
            data-testid="button-backfill-orders"
          >
            {backfillMutation.isPending ? (
              <>
                <Settings className="h-4 w-4 mr-2 animate-spin" />
                Importing Orders...
              </>
            ) : (
              <>
                <Download className="h-4 w-4 mr-2" />
                Import Orders from Oct 22
              </>
            )}
          </Button>
          <p className="text-xs text-gray-500 mt-2">
            This will scan all orders since October 22 and create Click & Collect records for Ship to Store orders.
            Existing orders won't be duplicated.
          </p>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Template Form */}
        <Card>
          <CardHeader>
            <CardTitle>{editingTemplate ? 'Edit Template' : 'Create New Template'}</CardTitle>
            <CardDescription>
              Day 0 sends immediately when order is ready. Other days count from ready date.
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
                  placeholder="e.g., Initial Confirmation"
                  required
                  data-testid="input-template-name"
                />
              </div>

              <div>
                <Label htmlFor="dayOffset">Day Offset</Label>
                <Input
                  id="dayOffset"
                  type="number"
                  value={formData.dayOffset}
                  onChange={(e) => setFormData({ ...formData, dayOffset: parseInt(e.target.value) })}
                  placeholder="0 = same day, 5 = 5 days later"
                  required
                  data-testid="input-day-offset"
                />
                <p className="text-xs text-gray-500 mt-1">
                  Day 0 = immediate when ready. Days 5/10/28 = days after order becomes ready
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

        {/* Templates List */}
        <Card>
          <CardHeader>
            <CardTitle>SMS Templates ({templates.length})</CardTitle>
            <CardDescription>Manage automated reminder templates</CardDescription>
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
                    <TableHead>Day</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {templates.map((template) => (
                    <TableRow key={template.id}>
                      <TableCell className="font-medium">{template.name}</TableCell>
                      <TableCell>Day {template.dayOffset}</TableCell>
                      <TableCell>
                        {template.isActive ? (
                          <span className="text-green-600 text-sm">Active</span>
                        ) : (
                          <span className="text-gray-400 text-sm">Inactive</span>
                        )}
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

      {/* Information Card */}
      <Card className="mt-6">
        <CardHeader>
          <CardTitle>How SMS Reminders Work</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-gray-600">
          <p>
            • SMS reminders are automatically sent based on the day offset from when the order was created
          </p>
          <p>
            • Day 0 = same day as order creation, Day 5 = 5 days after order creation, etc.
          </p>
          <p>
            • The scheduler runs daily at 9:00 AM and sends all due reminders for active templates
          </p>
          <p>
            • Only active templates will be used for automated reminders
          </p>
          <p>
            • You can use placeholders in your message content that will be replaced with actual order data
          </p>
          <p>
            • Default templates: Day 0 (confirmation), Day 5 (first reminder), Day 10 (second reminder), Day 28 (final/overdue)
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
