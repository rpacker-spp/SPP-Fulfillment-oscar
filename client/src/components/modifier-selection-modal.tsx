import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Checkbox } from "@/components/ui/checkbox";
import { Loader2, Settings, CheckCircle, AlertCircle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface ProductModifier {
  id: number;
  name: string;
  display_name: string;
  type: 'text' | 'textarea' | 'dropdown' | 'radio' | 'checkbox' | 'number' | 'date' | 'file' | 'product_list';
  required: boolean;
  option_values: Array<{
    id: number;
    label: string;
    value_data?: any;
    adjusters?: {
      price?: number;
      weight?: number;
    };
  }>;
}

interface ModifierSelection {
  option_id: number;
  option_value: string | number;
}

interface ModifierSelectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectProduct: (product: any, modifierSelections: ModifierSelection[]) => void;
  parentProduct: {
    productId: string;
    productName: string;
    sku: string;
    price: number;
    image_url?: string;
  };
  companyId?: string;
}

export default function ModifierSelectionModal({
  isOpen,
  onClose,
  onSelectProduct,
  parentProduct,
  companyId
}: ModifierSelectionModalProps) {
  const { toast } = useToast();
  const [modifierSelections, setModifierSelections] = useState<Record<number, string | number>>({});
  const [errors, setErrors] = useState<Record<number, string>>({});

  // Fetch modifiers for the parent product
  const { data: modifiers, isLoading, error } = useQuery({
    queryKey: ['/api/b2b/products', parentProduct.productId, 'modifiers', companyId],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (companyId) params.append("companyId", companyId);
      
      const response = await fetch(`/api/b2b/products/${parentProduct.productId}/modifiers?${params}`);
      if (!response.ok) {
        throw new Error("Failed to fetch modifiers");
      }
      return response.json();
    },
    enabled: isOpen && !!parentProduct.productId,
  });

  const handleModifierChange = (modifierId: number, value: string | number) => {
    setModifierSelections(prev => ({
      ...prev,
      [modifierId]: value
    }));
    
    // Clear error when value is provided
    if (value) {
      setErrors(prev => {
        const newErrors = { ...prev };
        delete newErrors[modifierId];
        return newErrors;
      });
    }
  };

  const validateSelections = () => {
    const newErrors: Record<number, string> = {};
    
    modifiers?.forEach((modifier: ProductModifier) => {
      if (modifier.required && !modifierSelections[modifier.id]) {
        newErrors[modifier.id] = `${modifier.display_name} is required`;
      }
    });
    
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleConfirmSelection = () => {
    if (!validateSelections()) {
      toast({
        title: "Required modifiers missing",
        description: "Please fill in all required customization options.",
        variant: "destructive",
      });
      return;
    }

    // Convert selections to API format
    const apiSelections: ModifierSelection[] = Object.entries(modifierSelections).map(([modifierId, value]) => ({
      option_id: parseInt(modifierId),
      option_value: value
    }));

    onSelectProduct(parentProduct, apiSelections);
    handleClose();
  };

  const handleClose = () => {
    setModifierSelections({});
    setErrors({});
    onClose();
  };

  const renderModifierInput = (modifier: ProductModifier) => {
    const value = modifierSelections[modifier.id] || '';
    const hasError = !!errors[modifier.id];

    switch (modifier.type) {
      case 'text':
      case 'number':
        return (
          <Input
            type={modifier.type}
            value={value}
            onChange={(e) => handleModifierChange(modifier.id, e.target.value)}
            placeholder={`Enter ${modifier.display_name.toLowerCase()}`}
            className={hasError ? 'border-destructive' : ''}
          />
        );

      case 'textarea':
        return (
          <Textarea
            value={value}
            onChange={(e) => handleModifierChange(modifier.id, e.target.value)}
            placeholder={`Enter ${modifier.display_name.toLowerCase()}`}
            className={hasError ? 'border-destructive' : ''}
            rows={3}
          />
        );

      case 'dropdown':
        return (
          <Select
            value={String(value)}
            onValueChange={(val) => handleModifierChange(modifier.id, val)}
          >
            <SelectTrigger className={hasError ? 'border-destructive' : ''}>
              <SelectValue placeholder={`Select ${modifier.display_name.toLowerCase()}`} />
            </SelectTrigger>
            <SelectContent>
              {modifier.option_values.map((option) => (
                <SelectItem key={option.id} value={String(option.id)}>
                  {option.label}
                  {option.adjusters?.price && (
                    <span className="text-muted-foreground ml-2">
                      ({option.adjusters.price > 0 ? '+' : ''}${option.adjusters.price.toFixed(2)})
                    </span>
                  )}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        );

      case 'radio':
        return (
          <RadioGroup
            value={String(value)}
            onValueChange={(val) => handleModifierChange(modifier.id, val)}
          >
            {modifier.option_values.map((option) => (
              <div key={option.id} className="flex items-center space-x-2">
                <RadioGroupItem value={String(option.id)} id={`radio-${modifier.id}-${option.id}`} />
                <Label htmlFor={`radio-${modifier.id}-${option.id}`} className="flex-1 cursor-pointer">
                  {option.label}
                  {option.adjusters?.price && (
                    <span className="text-muted-foreground ml-2">
                      ({option.adjusters.price > 0 ? '+' : ''}${option.adjusters.price.toFixed(2)})
                    </span>
                  )}
                </Label>
              </div>
            ))}
          </RadioGroup>
        );

      case 'checkbox':
        return (
          <div className="space-y-2">
            {modifier.option_values.map((option) => (
              <div key={option.id} className="flex items-center space-x-2">
                <Checkbox
                  id={`checkbox-${modifier.id}-${option.id}`}
                  checked={value === option.id}
                  onCheckedChange={(checked) => 
                    handleModifierChange(modifier.id, checked ? option.id : '')
                  }
                />
                <Label htmlFor={`checkbox-${modifier.id}-${option.id}`} className="flex-1 cursor-pointer">
                  {option.label}
                  {option.adjusters?.price && (
                    <span className="text-muted-foreground ml-2">
                      ({option.adjusters.price > 0 ? '+' : ''}${option.adjusters.price.toFixed(2)})
                    </span>
                  )}
                </Label>
              </div>
            ))}
          </div>
        );

      default:
        return (
          <Input
            value={value}
            onChange={(e) => handleModifierChange(modifier.id, e.target.value)}
            placeholder={`Enter ${modifier.display_name.toLowerCase()}`}
            className={hasError ? 'border-destructive' : ''}
          />
        );
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Settings className="h-5 w-5 text-primary" />
            Customize Product Options
          </DialogTitle>
          <DialogDescription>
            "{parentProduct.productName}" has customization options. Please configure your preferences.
          </DialogDescription>
        </DialogHeader>

        {isLoading && (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            <span className="ml-2 text-sm">Loading customization options...</span>
          </div>
        )}

        {error && (
          <div className="text-center py-8">
            <p className="text-sm text-destructive">Failed to load customization options. Please try again.</p>
          </div>
        )}

        {modifiers && (
          <div className="space-y-6">
            {/* Parent Product Info */}
            <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
              {parentProduct.image_url && (
                <img 
                  src={parentProduct.image_url} 
                  alt={parentProduct.productName}
                  className="w-12 h-12 object-cover rounded"
                />
              )}
              <div>
                <h3 className="font-medium text-sm">{parentProduct.productName}</h3>
                <p className="text-xs text-muted-foreground">SKU: {parentProduct.sku} | Base Price: ${parentProduct.price.toFixed(2)}</p>
              </div>
            </div>

            {/* Modifier Selection */}
            {modifiers.map((modifier: ProductModifier) => (
              <div key={modifier.id} className="space-y-2">
                <div className="flex items-center gap-2">
                  <Label className="font-medium text-sm">
                    {modifier.display_name}
                    {modifier.required && <span className="text-destructive ml-1">*</span>}
                  </Label>
                  {modifier.required && (
                    <Badge variant="secondary" className="text-xs">Required</Badge>
                  )}
                </div>
                
                {renderModifierInput(modifier)}
                
                {errors[modifier.id] && (
                  <div className="flex items-center gap-1 text-destructive text-xs">
                    <AlertCircle className="h-3 w-3" />
                    {errors[modifier.id]}
                  </div>
                )}
              </div>
            ))}

            {/* Selection Summary */}
            {Object.keys(modifierSelections).length > 0 && (
              <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
                <h4 className="font-medium text-sm mb-2 text-blue-900">Selected Customizations:</h4>
                <div className="space-y-1">
                  {Object.entries(modifierSelections).map(([modifierId, value]) => {
                    const modifier = modifiers.find((m: ProductModifier) => m.id === parseInt(modifierId));
                    const option = modifier?.option_values.find(opt => opt.id === value || opt.label === value);
                    
                    return (
                      <div key={modifierId} className="flex justify-between text-xs">
                        <span>{modifier?.display_name}:</span>
                        <span className="font-medium">
                          {option ? option.label : value}
                          {option?.adjusters?.price && (
                            <span className="text-muted-foreground ml-1">
                              ({option.adjusters.price > 0 ? '+' : ''}${option.adjusters.price.toFixed(2)})
                            </span>
                          )}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex justify-end space-x-2 pt-4 border-t">
              <Button variant="outline" onClick={handleClose}>
                Cancel
              </Button>
              <Button 
                onClick={handleConfirmSelection}
                className="min-w-[120px]"
              >
                <CheckCircle className="h-4 w-4 mr-2" />
                Add to Quote
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}