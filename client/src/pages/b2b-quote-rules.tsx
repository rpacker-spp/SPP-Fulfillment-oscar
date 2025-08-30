import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import MobileHeader from "@/components/mobile-header";
import { queryClient } from "@/lib/queryClient";
import { 
  Plus,
  Edit,
  Trash2,
  Settings,
  CheckCircle,
  AlertCircle,
  ArrowLeft
} from "lucide-react";

interface QuoteRule {
  id: number;
  name: string;
  ruleType: 'email_domain' | 'keyword' | 'regex' | 'customer_type';
  condition: string;
  action: 'set_company' | 'set_discount' | 'set_priority' | 'set_shipping' | 'set_custom_field';
  actionValue: string;
  priority: number;
  enabled: boolean;
  createdAt: string;
  createdBy: string;
}

export default function B2BQuoteRules() {
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const { toast } = useToast();
  const [editingRule, setEditingRule] = useState<QuoteRule | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [formData, setFormData] = useState({
    ruleType: 'email_domain' as QuoteRule['ruleType'],
    action: 'set_company' as QuoteRule['action'],
    enabled: true
  });

  const { data: rules, isLoading: rulesLoading } = useQuery<QuoteRule[]>({
    queryKey: ["/api/b2b-quote-rules"],
    enabled: isAuthenticated,
  });

  const createRuleMutation = useMutation({
    mutationFn: async (rule: Omit<QuoteRule, 'id' | 'createdAt' | 'createdBy'>) => {
      const response = await fetch("/api/b2b-quote-rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(rule),
      });
      if (!response.ok) throw new Error("Failed to create rule");
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Rule Created",
        description: "Quote processing rule has been created successfully",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/b2b-quote-rules"] });
      setIsDialogOpen(false);
      setEditingRule(null);
    },
    onError: (error) => {
      toast({
        title: "Failed to Create Rule",
        description: error instanceof Error ? error.message : "An error occurred",
        variant: "destructive",
      });
    },
  });

  const updateRuleMutation = useMutation({
    mutationFn: async ({ id, updates }: { id: number; updates: Partial<QuoteRule> }) => {
      const response = await fetch(`/api/b2b-quote-rules/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updates),
      });
      if (!response.ok) throw new Error("Failed to update rule");
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Rule Updated",
        description: "Quote processing rule has been updated successfully",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/b2b-quote-rules"] });
      setIsDialogOpen(false);
      setEditingRule(null);
    },
    onError: (error) => {
      toast({
        title: "Failed to Update Rule",
        description: error instanceof Error ? error.message : "An error occurred",
        variant: "destructive",
      });
    },
  });

  const deleteRuleMutation = useMutation({
    mutationFn: async (id: number) => {
      const response = await fetch(`/api/b2b-quote-rules/${id}`, {
        method: "DELETE",
      });
      if (!response.ok) throw new Error("Failed to delete rule");
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Rule Deleted",
        description: "Quote processing rule has been deleted successfully",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/b2b-quote-rules"] });
    },
    onError: (error) => {
      toast({
        title: "Failed to Delete Rule",
        description: error instanceof Error ? error.message : "An error occurred",
        variant: "destructive",
      });
    },
  });

  const handleToggleRule = (id: number, enabled: boolean) => {
    updateRuleMutation.mutate({ id, updates: { enabled } });
  };

  const handleEditRule = (rule: QuoteRule) => {
    setEditingRule(rule);
    setFormData({
      ruleType: rule.ruleType,
      action: rule.action,
      enabled: rule.enabled
    });
    setIsDialogOpen(true);
  };

  const handleCreateRule = () => {
    setEditingRule(null);
    setFormData({
      ruleType: 'email_domain',
      action: 'set_company',
      enabled: true
    });
    setIsDialogOpen(true);
  };

  const handleDeleteRule = (id: number) => {
    if (confirm("Are you sure you want to delete this rule?")) {
      deleteRuleMutation.mutate(id);
    }
  };

  const handleSaveRule = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const ruleData = {
      name: form.get("name") as string,
      ruleType: formData.ruleType,
      condition: form.get("condition") as string,
      action: formData.action,
      actionValue: form.get("actionValue") as string,
      priority: parseInt(form.get("priority") as string) || 1,
      enabled: formData.enabled,
    };

    if (editingRule) {
      updateRuleMutation.mutate({
        id: editingRule.id,
        updates: ruleData,
      });
    } else {
      createRuleMutation.mutate(ruleData);
    }
  };

  const getRuleTypeLabel = (type: string) => {
    switch (type) {
      case 'email_domain': return 'Email Domain';
      case 'keyword': return 'Keyword Match';
      case 'regex': return 'Regex Pattern';
      case 'customer_type': return 'Customer Type';
      default: return type;
    }
  };

  const getActionLabel = (action: string) => {
    switch (action) {
      case 'set_company': return 'Set Company Name';
      case 'set_discount': return 'Apply Discount';
      case 'set_priority': return 'Set Priority';
      case 'set_shipping': return 'Set Shipping Method';
      case 'set_custom_field': return 'Set Custom Field';
      default: return action;
    }
  };

  if (authLoading) {
    return <div>Loading...</div>;
  }

  if (!isAuthenticated) {
    return <div>Please log in to access this page.</div>;
  }

  return (
    <div className="min-h-screen bg-background">
      <MobileHeader title="Quote Processing Rules" showBackButton />
      
      <div className="container mx-auto p-4 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center gap-4">
          <div className="flex-1">
            <h1 className="text-2xl font-bold hidden md:block">Quote Processing Rules</h1>
            <p className="text-muted-foreground">
              Define rules to automatically process and enrich B2B quote data
            </p>
          </div>
          <div className="flex gap-2">
            <Button 
              variant="outline"
              onClick={() => window.location.href = '/b2b-quotes'}
            >
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to Quotes
            </Button>
            <Button onClick={handleCreateRule}>
              <Plus className="mr-2 h-4 w-4" />
              Add Rule
            </Button>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Active Rules</CardTitle>
            <CardDescription>
              Rules are applied in priority order when processing quote data
            </CardDescription>
          </CardHeader>
          <CardContent>
            {rulesLoading ? (
              <div className="text-center py-8 text-muted-foreground">
                Loading rules...
              </div>
            ) : rules && Array.isArray(rules) && rules.length > 0 ? (
              <div className="space-y-2">
                {rules
                  .sort((a: QuoteRule, b: QuoteRule) => a.priority - b.priority)
                  .map((rule: QuoteRule) => (
                    <div
                      key={rule.id}
                      className="flex items-center gap-3 p-3 border rounded-lg hover:bg-accent/50 transition-colors"
                    >
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-medium">{rule.name}</span>
                          <Badge variant="secondary" className="text-xs">
                            Priority {rule.priority}
                          </Badge>
                          <Badge variant={rule.enabled ? "default" : "outline"}>
                            {rule.enabled ? "Active" : "Disabled"}
                          </Badge>
                        </div>
                        <div className="text-sm text-muted-foreground mt-1">
                          <span className="font-medium">{getRuleTypeLabel(rule.ruleType)}:</span>{" "}
                          {rule.condition} → {getActionLabel(rule.action)}: {rule.actionValue}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Switch
                          checked={rule.enabled}
                          onCheckedChange={(checked) => handleToggleRule(rule.id, checked)}
                        />
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => handleEditRule(rule)}
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => handleDeleteRule(rule.id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
              </div>
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                No rules defined yet. Click "Add Rule" to create your first rule.
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>
              {editingRule ? "Edit Rule" : "Create New Rule"}
            </DialogTitle>
            <DialogDescription>
              Define how quote data should be processed based on specific conditions
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveRule}>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="name">Rule Name</Label>
                <Input
                  id="name"
                  name="name"
                  defaultValue={editingRule?.name}
                  placeholder="e.g., Acme Corp Domain Rule"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="ruleType">Rule Type</Label>
                  <Select
                    value={formData.ruleType}
                    onValueChange={(value) => setFormData(prev => ({ ...prev, ruleType: value as QuoteRule['ruleType'] }))}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="email_domain">Email Domain</SelectItem>
                      <SelectItem value="keyword">Keyword Match</SelectItem>
                      <SelectItem value="regex">Regex Pattern</SelectItem>
                      <SelectItem value="customer_type">Customer Type</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="priority">Priority</Label>
                  <Input
                    id="priority"
                    name="priority"
                    type="number"
                    defaultValue={editingRule?.priority || 1}
                    min="1"
                    max="100"
                    required
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="condition">Condition</Label>
                <Input
                  id="condition"
                  name="condition"
                  defaultValue={editingRule?.condition}
                  placeholder="e.g., @acme.com or PO-2025-*"
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="action">Action</Label>
                <Select
                  value={formData.action}
                  onValueChange={(value) => setFormData(prev => ({ ...prev, action: value as QuoteRule['action'] }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="set_company">Set Company Name</SelectItem>
                    <SelectItem value="set_discount">Apply Discount</SelectItem>
                    <SelectItem value="set_priority">Set Priority</SelectItem>
                    <SelectItem value="set_shipping">Set Shipping Method</SelectItem>
                    <SelectItem value="set_custom_field">Set Custom Field</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="actionValue">Action Value</Label>
                <Input
                  id="actionValue"
                  name="actionValue"
                  defaultValue={editingRule?.actionValue}
                  placeholder="e.g., Acme Corporation or 10%"
                  required
                />
              </div>

              <div className="flex items-center space-x-2">
                <Switch
                  id="enabled"
                  checked={formData.enabled}
                  onCheckedChange={(checked) => setFormData(prev => ({ ...prev, enabled: checked }))}
                />
                <Label htmlFor="enabled">Enable rule immediately</Label>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">
                {editingRule ? "Update Rule" : "Create Rule"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}