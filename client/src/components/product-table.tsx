import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import ProductImageModal from "./product-image-modal";
import type { OrderItem, BigCommerceProduct } from "@shared/schema";
import { CheckCircle, Clock, AlertTriangle, AlertCircle, Image, List, Plus, Minus, MoreVertical, RefreshCw, ShoppingCart, X } from "lucide-react";
import { HoverLift, PulseEffect, ShakeAnimation, AnimatedProgressBar } from "./micro-interactions";

interface ProductTableProps {
  items: OrderItem[];
  scannedItems: Record<string, number>;
  manualQuantities: Record<string, number>;
  onQuantityChange: (sku: string, quantity: number) => void;
  getTotalQuantity: (sku: string) => number;
  disabled?: boolean;
  onScannedQuantityClick?: (sku: string, name: string, requiredQuantity: number) => void;
  bigcommerceProducts?: BigCommerceProduct[];
  refundedItems?: Record<string, boolean>;
  onItemRefund?: (sku: string) => void;
  productDetails?: Record<string, any>; // Add product details to avoid individual API calls
  onItemManualOrderFlag?: (sku: string, flag: 'needs_ordering' | 'ordered' | 'dropship' | 'clear') => void;
  itemManualOrderFlags?: Record<string, 'needs_ordering' | 'ordered' | 'dropship' | null>;
}

// Component to display product variants (uses passed data instead of individual API calls)
const ProductVariants = ({ sku, productDetails }: { sku: string; productDetails?: Record<string, any> }) => {
  const product = productDetails?.[sku];

  if (!product?.variant_options || product.variant_options.length === 0) {
    return null;
  }

  return (
    <div className="flex flex-wrap gap-1 mt-1">
      {product.variant_options.map((option: any, index: number) => (
        <span key={index} className="inline-block bg-blue-100 text-blue-800 text-xs px-2 py-1 rounded">
          {option.option_name}: {option.option_value}
        </span>
      ))}
    </div>
  );
};

export default function ProductTable({ 
  items, 
  scannedItems, 
  manualQuantities, 
  onQuantityChange, 
  getTotalQuantity,
  disabled = false,
  onScannedQuantityClick,
  bigcommerceProducts = [],
  refundedItems = {},
  onItemRefund,
  productDetails = {},
  onItemManualOrderFlag,
  itemManualOrderFlags = {}
}: ProductTableProps) {
  // Ensure bigcommerceProducts is always an array to prevent runtime errors
  const safeProducts = Array.isArray(bigcommerceProducts) ? bigcommerceProducts : [];
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<{ sku: string; name: string } | null>(null);

  // Helper function to calculate line cost (quantity × unit price)
  const getLineCost = (item: OrderItem) => {
    const product = safeProducts.find(p => p.sku === item.sku);
    if (!product || !product.price_inc_tax) return 0;
    
    const unitPrice = parseFloat(product.price_inc_tax);
    return unitPrice * item.quantity;
  };

  // Helper function to format currency
  const formatCurrency = (amount: number) => {
    return `$${amount.toFixed(2)}`;
  };

  const handleImageClick = (sku: string, name: string) => {
    setSelectedProduct({ sku, name });
    setModalOpen(true);
  };

  // Component to display product image (uses passed data instead of individual API calls)
  const ProductImage = ({ sku, name, productDetails }: { sku: string; name: string; productDetails?: Record<string, any> }) => {
    const product = productDetails?.[sku];
    const images: any[] = product?.images || [];
    const thumbnailImage = images.find((img: any) => img.is_thumbnail) ||
      images.slice().sort((a: any, b: any) => (a.sort_order ?? Infinity) - (b.sort_order ?? Infinity))[0] ||
      images[0];
    const imageUrl = thumbnailImage?.thumbnail_url || thumbnailImage?.image_url;

    return (
      <div 
        className="w-12 h-12 bg-gray-100 rounded-lg border-2 border-gray-200 overflow-hidden cursor-pointer hover:border-blue-400 transition-colors flex-shrink-0"
        onClick={() => handleImageClick(sku, name)}
        title="Click to view product details"
      >
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={name}
            className="w-full h-full object-cover"
            onError={(e) => {
              const target = e.target as HTMLImageElement;
              target.style.display = 'none';
              const parent = target.parentElement;
              if (parent) {
                parent.innerHTML = '<div class="w-full h-full flex items-center justify-center"><svg class="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="m2 2 20 20M10.5 10.5l4.5 4.5m-4.5-4.5L15 15M4.5 4.5L19 19m-4.5-4.5L19 19M15 15l-4.5-4.5M15 15l4.5 4.5M4.5 4.5l10.5 10.5m0 0L19 19"></path></svg></div>';
              }
            }}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <Image className="w-5 h-5 text-gray-400" />
          </div>
        )}
      </div>
    );
  };
  
  const getStatusBadge = (item: OrderItem) => {
    const isRefunded = refundedItems[item.sku];
    const totalQty = getTotalQuantity(item.sku);
    const expectedQty = item.quantity;
    
    // Refunded items get red pill indicator and take priority
    if (isRefunded) {
      return (
        <Badge className="bg-red-500 text-white">
          <RefreshCw className="w-3 h-3 mr-1" />Refunded
        </Badge>
      );
    }
    
    if (totalQty > expectedQty) {
      return (
        <Badge className="bg-red-100 text-red-800">
          <AlertTriangle className="w-3 h-3 mr-1" />Error
        </Badge>
      );
    } else if (totalQty === expectedQty) {
      return (
        <Badge className="bg-green-100 text-green-800">
          <CheckCircle className="w-3 h-3 mr-1" />Complete
        </Badge>
      );
    } else if (totalQty > 0) {
      return (
        <Badge className="bg-yellow-100 text-yellow-800">
          <AlertCircle className="w-3 h-3 mr-1" />Partial
        </Badge>
      );
    } else {
      return (
        <Badge className="bg-gray-100 text-gray-800">
          <Clock className="w-3 h-3 mr-1" />Pending
        </Badge>
      );
    }
  };

  const getQuantityColor = (current: number, expected: number) => {
    if (current > expected) return "text-red-600";
    if (current === expected) return "text-success";
    if (current > 0) return "text-warning";
    return "text-warning";
  };

  return (
    <>
      <Card className="bg-surface rounded-xl shadow-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-200">
          <h3 className="text-lg font-semibold text-secondary">
            <List className="w-5 h-5 text-primary mr-2 inline" />Order Items
          </h3>
        </div>
        
        {/* Desktop Table View */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full table-fixed border-collapse">
            <colgroup><col style={{width: '35%'}} /><col style={{width: '10%'}} /><col style={{width: '10%'}} /><col style={{width: '15%'}} /><col style={{width: '12%'}} /><col style={{width: '10%'}} /><col style={{width: '8%'}} /></colgroup>
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Product
                </th>
                <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Expected
                </th>
                <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Scanned
                </th>
                <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Manual Qty
                </th>
                <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Line Cost
                </th>
                <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Status
                </th>
                <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {items.map((item) => {
                const currentTotal = getTotalQuantity(item.sku);
                const isComplete = currentTotal === item.quantity;
                const isOverscanned = currentTotal > item.quantity;
                const progress = Math.min((currentTotal / item.quantity) * 100, 100);
                
                return (
                    <tr key={item.sku} className={`transition-all duration-300 hover:shadow-sm ${isComplete ? 'bg-green-50' : isOverscanned ? 'bg-red-50' : 'hover:bg-gray-50'}`}>
                      <td className="px-4 py-4">
                        <div className="flex items-center space-x-3 overflow-hidden">
                          <ProductImage sku={item.sku} name={item.name} productDetails={productDetails} />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <div className="text-sm font-medium text-gray-900 truncate" title={item.name}>{item.name}</div>
                              {/* Manual Order Flag Indicator */}
                              {itemManualOrderFlags && itemManualOrderFlags[item.sku] && (
                                <div className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${
                                  itemManualOrderFlags[item.sku] === 'needs_ordering'
                                    ? 'bg-orange-100 text-orange-700'
                                    : 'bg-green-100 text-green-700'
                                }`}>
                                  {itemManualOrderFlags[item.sku] === 'needs_ordering' ? (
                                    <>
                                      <AlertTriangle className="w-3 h-3" />
                                      <span>Needs Order</span>
                                    </>
                                  ) : (
                                    <>
                                      <ShoppingCart className="w-3 h-3" />
                                      <span>Ordered</span>
                                    </>
                                  )}
                                </div>
                              )}
                            </div>
                            <div className="text-sm text-gray-500">SKU: {item.sku}</div>
                            <ProductVariants sku={item.sku} productDetails={productDetails} />
                            <AnimatedProgressBar 
                              progress={progress} 
                              className="mt-2 h-1" 
                            />
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap text-center">
                        <span className="text-lg font-semibold text-secondary">{item.quantity}</span>
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap text-center">
                        <PulseEffect trigger={scannedItems[item.sku] > 0}>
                          <span 
                            className={`text-lg font-semibold cursor-pointer hover:underline transition-all duration-200 hover:scale-110 ${getQuantityColor(scannedItems[item.sku] || 0, item.quantity)}`}
                            onClick={() => onScannedQuantityClick && onScannedQuantityClick(item.sku, item.name, item.quantity)}
                            title="Click to set scanned quantity"
                          >
                            {scannedItems[item.sku] || 0}
                          </span>
                        </PulseEffect>
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap text-center">
                        <div className="flex items-center justify-center space-x-1">
                          <Button
                            onClick={() => onQuantityChange(item.sku, Math.max(0, (manualQuantities[item.sku] || 0) - 1))}
                            variant="outline"
                            size="sm"
                            className="w-7 h-7 rounded-full p-0 hover:bg-red-50 hover:border-red-300 transition-all duration-200 hover:scale-110 active:scale-95"
                            disabled={disabled || (manualQuantities[item.sku] || 0) <= 0}
                            title="Reduce quantity"
                          >
                            <Minus className="w-3 h-3" />
                          </Button>
                          <Input
                            type="number"
                            value={manualQuantities[item.sku] || ""}
                            onChange={(e) => {
                              const value = e.target.value;
                              if (value === "") {
                                onQuantityChange(item.sku, 0);
                              } else {
                                const numValue = parseInt(value);
                                if (!isNaN(numValue)) {
                                  onQuantityChange(item.sku, Math.max(0, numValue));
                                }
                              }
                            }}
                            className={`w-14 text-center text-sm transition-all duration-200 focus:scale-105 ${disabled ? 'bg-gray-100' : ''}`}
                            title={disabled ? "Order is read-only" : "Manual quantity (minimum 0)"}
                            placeholder="0"
                            inputMode="numeric"
                            disabled={disabled}
                            min="0"
                          />
                          <Button
                            onClick={() => onQuantityChange(item.sku, (manualQuantities[item.sku] || 0) + 1)}
                            variant="outline"
                            size="sm"
                            className="w-7 h-7 rounded-full p-0 hover:bg-green-50 hover:border-green-300 transition-all duration-200 hover:scale-110 active:scale-95"
                            disabled={disabled}
                          >
                            <Plus className="w-3 h-3" />
                          </Button>
                        </div>
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap text-center">
                        <span className="text-sm font-semibold text-gray-900">
                          {formatCurrency(getLineCost(item))}
                        </span>
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap text-center">
                        <PulseEffect trigger={isComplete}>
                          {getStatusBadge(item)}
                        </PulseEffect>
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap text-center">
                        {onItemRefund && (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="w-8 h-8 p-0 hover:bg-gray-100"
                                disabled={disabled}
                              >
                                <MoreVertical className="w-4 h-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-56">
                              {/* Refund Action */}
                              {!refundedItems[item.sku] ? (
                                <DropdownMenuItem
                                  onClick={() => onItemRefund && onItemRefund(item.sku)}
                                  className="text-red-600 focus:text-red-600"
                                >
                                  <RefreshCw className="w-4 h-4 mr-2" />
                                  Mark as Refunded
                                </DropdownMenuItem>
                              ) : (
                                <DropdownMenuItem disabled className="text-gray-400">
                                  <RefreshCw className="w-4 h-4 mr-2" />
                                  Already Refunded
                                </DropdownMenuItem>
                              )}
                              
                              {/* Separator */}
                              <div className="my-1 h-px bg-gray-200" />
                              
                              {/* Manual Order Flag Actions */}
                              <DropdownMenuItem
                                onClick={() => onItemManualOrderFlag && onItemManualOrderFlag(item.sku, 'needs_ordering')}
                                className={itemManualOrderFlags[item.sku] === 'needs_ordering' ? "text-orange-600 bg-orange-50" : "text-orange-600"}
                              >
                                <AlertTriangle className="w-4 h-4 mr-2" />
                                Flag Item Needs Ordering
                              </DropdownMenuItem>
                              
                              <DropdownMenuItem
                                onClick={() => onItemManualOrderFlag && onItemManualOrderFlag(item.sku, 'ordered')}
                                className={itemManualOrderFlags[item.sku] === 'ordered' ? "text-green-600 bg-green-50" : "text-green-600"}
                              >
                                <ShoppingCart className="w-4 h-4 mr-2" />
                                Mark Item Ordered
                              </DropdownMenuItem>
                              
                              <DropdownMenuItem
                                onClick={() => onItemManualOrderFlag && onItemManualOrderFlag(item.sku, 'clear')}
                                className="text-gray-600"
                                disabled={!itemManualOrderFlags[item.sku]}
                              >
                                <X className="w-4 h-4 mr-2" />
                                Clear Manual Order Flag
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}
                      </td>
                    </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Mobile Card View */}
        <div className="md:hidden space-y-4 p-4">
          {items.map((item) => (
            <Card key={item.sku} className="p-4 bg-white border border-gray-200 rounded-lg">
              <div className="space-y-3">
                {/* Header with image and product info */}
                <div className="flex items-start space-x-3">
                  <ProductImage sku={item.sku} name={item.name} productDetails={productDetails} />
                  <div className="flex-1 min-w-0">
                    <h4 className="text-sm font-medium text-gray-900 break-words">{item.name}</h4>
                    <p className="text-sm text-gray-500">SKU: {item.sku}</p>
                    <ProductVariants sku={item.sku} productDetails={productDetails} />
                    {/* Manual Order Flag Indicator */}
                    {itemManualOrderFlags && itemManualOrderFlags[item.sku] && (
                      <div className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium mt-2 ${
                        itemManualOrderFlags[item.sku] === 'needs_ordering'
                          ? 'bg-orange-100 text-orange-700'
                          : 'bg-green-100 text-green-700'
                      }`}>
                        {itemManualOrderFlags[item.sku] === 'needs_ordering' ? (
                          <>
                            <AlertTriangle className="w-3 h-3" />
                            <span>Needs Order</span>
                          </>
                        ) : (
                          <>
                            <ShoppingCart className="w-3 h-3" />
                            <span>Ordered</span>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="flex-shrink-0">
                    {getStatusBadge(item)}
                  </div>
                </div>

                {/* Quantities Row */}
                <div className="grid grid-cols-2 gap-4 text-center">
                  <div>
                    <div className="text-xs text-gray-500 uppercase tracking-wider mb-1">Expected</div>
                    <span className="text-lg font-semibold text-secondary">{item.quantity}</span>
                  </div>
                  <div>
                    <div className="text-xs text-gray-500 uppercase tracking-wider mb-1">Scanned</div>
                    <span 
                      className={`text-lg font-semibold cursor-pointer hover:underline ${getQuantityColor(scannedItems[item.sku] || 0, item.quantity)}`}
                      onClick={() => onScannedQuantityClick && onScannedQuantityClick(item.sku, item.name, item.quantity)}
                      title="Click to set scanned quantity"
                    >
                      {scannedItems[item.sku] || 0}
                    </span>
                  </div>
                </div>

                {/* Manual Quantity Controls */}
                <div>
                  <div className="text-xs text-gray-500 uppercase tracking-wider mb-2 text-center">Manual Quantity</div>
                  <div className="flex items-center justify-center space-x-2">
                    <Button
                      onClick={() => onQuantityChange(item.sku, Math.max(0, (manualQuantities[item.sku] || 0) - 1))}
                      variant="outline"
                      size="sm"
                      className="w-10 h-10 rounded-full p-0 hover:bg-red-50 hover:border-red-300"
                      disabled={disabled || (manualQuantities[item.sku] || 0) <= 0}
                      title="Reduce quantity"
                    >
                      <Minus className="w-4 h-4" />
                    </Button>
                    <Input
                      type="number"
                      value={manualQuantities[item.sku] || ""}
                      onChange={(e) => {
                        const value = e.target.value;
                        if (value === "") {
                          onQuantityChange(item.sku, 0);
                        } else {
                          const numValue = parseInt(value);
                          if (!isNaN(numValue)) {
                            onQuantityChange(item.sku, Math.max(0, numValue));
                          }
                        }
                      }}
                      className={`w-20 text-center ${disabled ? 'bg-gray-100' : ''}`}
                      title={disabled ? "Order is read-only" : "Manual quantity (minimum 0)"}
                      placeholder="0"
                      inputMode="numeric"
                      disabled={disabled}
                      min="0"
                    />
                    <Button
                      onClick={() => onQuantityChange(item.sku, (manualQuantities[item.sku] || 0) + 1)}
                      variant="outline"
                      size="sm"
                      className="w-10 h-10 rounded-full p-0 hover:bg-green-50 hover:border-green-300"
                      disabled={disabled}
                    >
                      <Plus className="w-4 h-4" />
                    </Button>
                  </div>
                </div>

                {/* Line Cost */}
                <div className="text-center">
                  <div className="text-xs text-gray-500 uppercase tracking-wider mb-1">Line Cost</div>
                  <span className="text-lg font-semibold text-gray-900">
                    {formatCurrency(getLineCost(item))}
                  </span>
                </div>

                {/* Actions Dropdown for Mobile */}
                {onItemRefund && (
                  <div className="flex justify-center">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="outline"
                          size="sm"
                          className="w-full hover:bg-gray-100"
                          disabled={disabled}
                        >
                          <MoreVertical className="w-4 h-4 mr-2" />
                          Actions
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="center">
                        {!refundedItems[item.sku] ? (
                          <DropdownMenuItem
                            onClick={() => onItemRefund(item.sku)}
                            className="text-red-600 focus:text-red-600"
                          >
                            <RefreshCw className="w-4 h-4 mr-2" />
                            Mark as Refunded
                          </DropdownMenuItem>
                        ) : (
                          <DropdownMenuItem disabled className="text-gray-400">
                            <RefreshCw className="w-4 h-4 mr-2" />
                            Already Refunded
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                )}
              </div>
            </Card>
          ))}
        </div>
      </Card>
      
      {/* Product Image Modal */}
      {selectedProduct && (
        <ProductImageModal
          isOpen={modalOpen}
          onClose={() => setModalOpen(false)}
          sku={selectedProduct.sku}
          productName={selectedProduct.name}
        />
      )}
    </>
  );
}
