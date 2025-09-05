import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2, Package, CheckCircle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface VariantOption {
  id: number;
  label: string;
  option_display_name: string;
  option_id: number;
}

interface ProductVariant {
  productId: string;
  variantId: string;
  sku: string;
  productName: string;
  calculated_price: number;
  cost_price: number;
  price: number;
  inventory_level: number;
  purchasing_disabled: boolean;
  minQuantity: number;
  maxQuantity: number;
  image_url: string;
  option_values: VariantOption[];
}

interface VariantSelectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectVariant: (variant: ProductVariant) => void;
  parentProduct: {
    productId: string;
    productName: string;
    image_url?: string;
  };
  companyId?: string;
}

export default function VariantSelectionModal({
  isOpen,
  onClose,
  onSelectVariant,
  parentProduct,
  companyId
}: VariantSelectionModalProps) {
  const { toast } = useToast();
  const [selectedVariant, setSelectedVariant] = useState<ProductVariant | null>(null);

  // Fetch variants for the parent product
  const { data: variants, isLoading, error } = useQuery({
    queryKey: ['/api/b2b/products', parentProduct.productId, 'variants', companyId],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (companyId) params.append("companyId", companyId);
      
      const response = await fetch(`/api/b2b/products/${parentProduct.productId}/variants?${params}`);
      if (!response.ok) {
        throw new Error("Failed to fetch variants");
      }
      return response.json();
    },
    enabled: isOpen && !!parentProduct.productId,
  });

  // Group options by type (e.g., Color, Size)
  const groupedOptions = variants?.reduce((acc: Record<string, VariantOption[]>, variant: ProductVariant) => {
    variant.option_values?.forEach((option) => {
      const optionName = option.option_display_name;
      if (!acc[optionName]) {
        acc[optionName] = [];
      }
      // Only add if not already present
      if (!acc[optionName].some(existing => existing.id === option.id)) {
        acc[optionName].push(option);
      }
    });
    return acc;
  }, {}) || {};

  const handleVariantSelect = (variant: ProductVariant) => {
    setSelectedVariant(variant);
  };

  const handleConfirmSelection = () => {
    if (selectedVariant) {
      onSelectVariant(selectedVariant);
      onClose();
      setSelectedVariant(null);
    } else {
      toast({
        title: "No variant selected",
        description: "Please select a variant before continuing.",
        variant: "destructive",
      });
    }
  };

  const handleClose = () => {
    setSelectedVariant(null);
    onClose();
  };

  // Get selected option values for easy comparison
  const getSelectedOptions = () => {
    if (!selectedVariant) return {};
    const options: Record<string, number> = {};
    selectedVariant.option_values?.forEach((option) => {
      options[option.option_display_name] = option.id;
    });
    return options;
  };

  const selectedOptions = getSelectedOptions();

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Package className="h-5 w-5 text-primary" />
            Select Product Variant
          </DialogTitle>
          <DialogDescription>
            "{parentProduct.productName}" has multiple variants. Please choose the specific option you need.
          </DialogDescription>
        </DialogHeader>

        {isLoading && (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            <span className="ml-2 text-sm">Loading variants...</span>
          </div>
        )}

        {error && (
          <div className="text-center py-8">
            <p className="text-sm text-destructive">Failed to load variants. Please try again.</p>
          </div>
        )}

        {variants && (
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
                <p className="text-xs text-muted-foreground">Choose from {variants.length} variant{variants.length !== 1 ? 's' : ''}</p>
              </div>
            </div>

            {/* Option Selection */}
            {Object.entries(groupedOptions).map(([optionName, options]) => (
              <div key={optionName} className="space-y-2">
                <h4 className="font-medium text-sm">{optionName}:</h4>
                <div className="flex flex-wrap gap-2">
                  {options.map((option) => {
                    const isSelected = selectedOptions[optionName] === option.id;
                    const variantsWithThisOption = variants.filter((v: ProductVariant) =>
                      v.option_values?.some(opt => opt.id === option.id)
                    );
                    
                    return (
                      <Button
                        key={option.id}
                        variant={isSelected ? "default" : "outline"}
                        size="sm"
                        onClick={() => {
                          // Find variant that has this specific combination of options
                          const newSelectedOptions = { ...selectedOptions, [optionName]: option.id };
                          const matchingVariant = variants.find((v: ProductVariant) => {
                            if (!v.option_values) return false;
                            const variantOptions: Record<string, number> = {};
                            v.option_values.forEach((opt) => {
                              variantOptions[opt.option_display_name] = opt.id;
                            });
                            return Object.entries(newSelectedOptions).every(([key, value]) => 
                              variantOptions[key] === value
                            );
                          });
                          
                          if (matchingVariant) {
                            handleVariantSelect(matchingVariant);
                          }
                        }}
                        className={`${isSelected ? 'ring-2 ring-primary ring-offset-2' : ''}`}
                        disabled={variantsWithThisOption.length === 0}
                      >
                        {option.label}
                        {isSelected && <CheckCircle className="ml-1 h-3 w-3" />}
                      </Button>
                    );
                  })}
                </div>
              </div>
            ))}

            {/* Selected Variant Preview */}
            {selectedVariant && (
              <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
                <h4 className="font-medium text-sm mb-2 text-blue-900">Selected Variant:</h4>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium text-sm">{selectedVariant.productName}</p>
                    <p className="text-xs text-muted-foreground">SKU: {selectedVariant.sku}</p>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {selectedVariant.option_values?.map((option, index) => (
                        <Badge key={index} variant="secondary" className="text-xs">
                          {option.option_display_name}: {option.label}
                        </Badge>
                      ))}
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-medium text-sm">
                      ${selectedVariant.calculated_price?.toFixed(2) || selectedVariant.price?.toFixed(2) || '0.00'}
                    </p>
                    {selectedVariant.calculated_price && selectedVariant.calculated_price !== selectedVariant.price && (
                      <p className="text-xs text-muted-foreground line-through">
                        ${selectedVariant.price?.toFixed(2)}
                      </p>
                    )}
                  </div>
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
                disabled={!selectedVariant}
                className="min-w-[120px]"
              >
                Add to Quote
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}