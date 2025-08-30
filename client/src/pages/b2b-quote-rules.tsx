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
  ruleName: string;
  ruleType: string;
  conditions: Array<{
    field: string;
    operator: string;
    value: any;
  }>;
  actions: Array<{
    type: string;
    value: number;
    valueType: string;
    description?: string;
  }>;
  priority: number;
  isActive: boolean;
  createdAt: string;
  createdBy?: number;
}

export default function B2BQuoteRules() {
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const { toast } = useToast();
  const [editingRule, setEditingRule] = useState<QuoteRule | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [formData, setFormData] = useState({
    ruleType: 'shipping',
    field: 'customer_email',
    operator: 'contains',
    actionType: 'add_shipping',
    valueType: 'fixed',
    isActive: true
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

  const handleToggleRule = (id: number, isActive: boolean) => {
    updateRuleMutation.mutate({ id, updates: { isActive } });
  };

  const handleEditRule = (rule: QuoteRule) => {
    setEditingRule(rule);
    const condition = rule.conditions?.[0];
    const action = rule.actions?.[0];
    setFormData({
      ruleType: rule.ruleType,
      field: condition?.field || 'customer_email',
      operator: condition?.operator || 'contains',
      actionType: action?.type || 'add_shipping',
      valueType: action?.valueType || 'fixed',
      isActive: rule.isActive
    });
    setIsDialogOpen(true);
  };

  const handleCreateRule = () => {
    setEditingRule(null);
    setFormData({
      ruleType: 'shipping',
      field: 'customer_email',
      operator: 'contains',
      actionType: 'add_shipping',
      valueType: 'fixed',
      isActive: true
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
      ruleName: form.get("ruleName") as string,
      ruleType: formData.ruleType,
      conditions: [{
        field: formData.field,
        operator: formData.operator,
        value: form.get("conditionValue") as string
      }],
      actions: [{
        type: formData.actionType,
        value: parseFloat(form.get("actionValue") as string) || 0,
        valueType: formData.valueType,
        description: form.get("actionDescription") as string || undefined
      }],
      priority: parseInt(form.get("priority") as string) || 1,
      isActive: formData.isActive,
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
                          <span className="font-medium">{rule.ruleName}</span>
                          <Badge variant="secondary" className="text-xs">
                            Priority {rule.priority}
                          </Badge>
                          <Badge variant={rule.isActive ? "default" : "outline"}>
                            {rule.isActive ? "Active" : "Disabled"}
                          </Badge>
                        </div>
                        <div className="text-sm text-muted-foreground mt-1">
                          <span className="font-medium">{rule.ruleType}:</span>{" "}
                          {rule.conditions?.[0]?.field} {rule.conditions?.[0]?.operator} {rule.conditions?.[0]?.value} → 
                          {rule.actions?.[0]?.type}: {rule.actions?.[0]?.value} ({rule.actions?.[0]?.valueType})
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Switch
                          checked={rule.isActive}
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
                <Label htmlFor="ruleName">Rule Name</Label>
                <Input
                  id="ruleName"
                  name="ruleName"
                  defaultValue={editingRule?.ruleName}
                  placeholder="e.g., Acme Corp Domain Rule"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="ruleType">Rule Type</Label>
                  <Select
                    value={formData.ruleType}
                    onValueChange={(value) => setFormData(prev => ({ ...prev, ruleType: value }))}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="shipping">Shipping</SelectItem>
                      <SelectItem value="discount">Discount</SelectItem>
                      <SelectItem value="markup">Markup</SelectItem>
                      <SelectItem value="minimum_order">Minimum Order</SelectItem>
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

              <div className="grid grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="field">Field</Label>
                  <Select
                    value={formData.field}
                    onValueChange={(value) => setFormData(prev => ({ ...prev, field: value }))}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="customer_email">Customer Email</SelectItem>
                      <SelectItem value="customer_type">Customer Type</SelectItem>
                      <SelectItem value="order_total">Order Total</SelectItem>
                      <SelectItem value="quantity">Quantity</SelectItem>
                      <SelectItem value="product_category">Product Category</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor="operator">Operator</Label>
                  <Select
                    value={formData.operator}
                    onValueChange={(value) => setFormData(prev => ({ ...prev, operator: value }))}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="equals">Is</SelectItem>
                      <SelectItem value="not_equals">Is Not</SelectItem>
                      <SelectItem value="contains">Contains</SelectItem>
                      <SelectItem value="starts_with">Starts With</SelectItem>
                      <SelectItem value="greater_than">Greater Than</SelectItem>
                      <SelectItem value="less_than">Less Than</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor="conditionValue">Value</Label>
                  <Input
                    id="conditionValue"
                    name="conditionValue"
                    defaultValue={editingRule?.conditions?.[0]?.value}
                    placeholder="e.g., @acme.com or 100"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="actionType">Action Type</Label>
                  <Select
                    value={formData.actionType}
                    onValueChange={(value) => setFormData(prev => ({ ...prev, actionType: value }))}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="add_shipping">Add Shipping</SelectItem>
                      <SelectItem value="apply_discount">Apply Discount</SelectItem>
                      <SelectItem value="apply_markup">Apply Markup</SelectItem>
                      <SelectItem value="add_fee">Add Fee</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor="valueType">Value Type</Label>
                  <Select
                    value={formData.valueType}
                    onValueChange={(value) => setFormData(prev => ({ ...prev, valueType: value }))}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="fixed">Fixed Amount</SelectItem>
                      <SelectItem value="percentage">Percentage</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="actionValue">Action Value</Label>
                <Input
                  id="actionValue"
                  name="actionValue"
                  type="number"
                  step="0.01"
                  defaultValue={editingRule?.actions?.[0]?.value}
                  placeholder="e.g., 15.00 or 10"
                  required
                />
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="actionDescription">Description (Optional)</Label>
                <Input
                  id="actionDescription"
                  name="actionDescription"
                  defaultValue={editingRule?.actions?.[0]?.description}
                  placeholder="e.g., Standard shipping fee"
                />
              </div>

              <div className="flex items-center space-x-2">
                <Switch
                  id="isActive"
                  checked={formData.isActive}
                  onCheckedChange={(checked) => setFormData(prev => ({ ...prev, isActive: checked }))}
                />
                <Label htmlFor="isActive">Enable rule immediately</Label>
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