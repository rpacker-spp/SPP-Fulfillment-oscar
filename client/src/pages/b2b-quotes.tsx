import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";

import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import MobileHeader from "@/components/mobile-header";
import { queryClient } from "@/lib/queryClient";
import {
  Mail,
  FileText,
  Package,
  Truck,
  Send,
  CheckCircle,
  AlertCircle,
  Plus,
  Trash2,
  Edit,
  Copy,
  Download,
  RefreshCw,
  Settings,
  Brain,
  ArrowRight,
  Save,
  Loader2,
  Building2,
  MapPin,
  Search,
  Check,
  ChevronDown,
  ChevronsUpDown,
  Eye,
  MoreHorizontal,
  CheckSquare,
  Square,
  Archive,
  X
} from "lucide-react";
import { debounce } from "lodash";
import { AddressAutocomplete } from "@/components/address-autocomplete";
import { useTitle } from "@/hooks/useTitle";
import { EmailConfirmationModal, type EmailConfig } from "@/components/email-confirmation-modal";
import VariantSelectionModal from "@/components/variant-selection-modal";
import ModifierSelectionModal from "@/components/modifier-selection-modal";

// Product modifier interface for customization options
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

// Modifier selection interface for quote line items
interface ModifierSelection {
  option_id: number;
  option_value: string | number;
}

// Variant Option interface matching BigCommerce B2B API structure
interface VariantOption {
  id: number;                    // option value ID
  label: string;                 // display label (e.g., "Red", "Large")
  option_id: number;             // option ID (e.g., color, size)
  option_display_name: string;   // option name (e.g., "Color", "Size")
}

// B2B Product interface for API responses
interface B2BProduct {
  productId: string;
  variantId: string;
  sku: string;
  productName: string;
  calculated_price: number;
  cost_price: number;
  price: number; // Added missing price property
  inventory_level: number;
  purchasing_disabled: boolean;
  minQuantity: number;
  maxQuantity: number;
  image_url: string;
  // Price source indicates how the price was determined
  price_source?: 'sale' | 'company' | 'individual' | 'catalog';
  // Enhanced: variant options with proper typing
  option_values: VariantOption[];
  // NEW: for modifiers (customizations)
  modifiers?: ProductModifier[];
  hasVariants?: boolean;
  hasModifiers?: boolean;
  // Temporary field for storing modifier selections
  _modifier_selections?: ModifierSelection[];
}

// Enhanced QuoteLineItem with B2B support
interface QuoteLineItem {
  sku: string;
  name: string;
  quantity: number;
  price: number;
  priceOverride?: number;
  discountPercent?: number;
  b2bProductData?: B2BProduct;
  // NEW: Support for modifier selections
  option_selections?: ModifierSelection[];
  // Enhanced: Track variant option state
  variant_options?: VariantOption[];
}

// Inline Product Search Component
function InlineProductSearch({ 
  companyId,
  buyerEmail,
  onSelectProduct 
}: { 
  companyId?: string;
  buyerEmail?: string;
  onSelectProduct: (product: B2BProduct) => void;
}) {
  const [searchTerm, setSearchTerm] = useState("");
  const [searching, setSearching] = useState(false);
  const [products, setProducts] = useState<B2BProduct[]>([]);
  const [matchType, setMatchType] = useState<string>("");
  const [isExpanded, setIsExpanded] = useState(false);
  const [variantModalOpen, setVariantModalOpen] = useState(false);
  const [parentProductForVariants, setParentProductForVariants] = useState<{
    productId: string;
    productName: string;
    image_url?: string;
  } | null>(null);
  const [modifierModalOpen, setModifierModalOpen] = useState(false);
  const [parentProductForModifiers, setParentProductForModifiers] = useState<{
    productId: string;
    productName: string;
    sku: string;
    price: number;
    image_url?: string;
  } | null>(null);

  const performSearch = async () => {
    if (!searchTerm.trim()) {
      setProducts([]);
      setMatchType("");
      return;
    }

    setSearching(true);
    setIsExpanded(true);
    try {
      const params = new URLSearchParams({ query: searchTerm.trim() });
      if (companyId) params.append("companyId", companyId);
      if (buyerEmail) params.append("buyerEmail", buyerEmail);
      
      const response = await fetch(`/api/b2b/products/search?${params}`);
      if (response.ok) {
        const data = await response.json();
        setProducts(data.products || []);
        setMatchType(data.matchType || "");
      }
    } catch (error) {
      console.error("Error searching products:", error);
    } finally {
      setSearching(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      performSearch();
    }
  };

  // Helper function to detect if a product is a parent product that needs variant selection
  const isParentProduct = (product: B2BProduct): boolean => {
    // A product is a parent ONLY if it has no specific variantId AND has configurable options
    // Parent products typically have variantId = "0", "", or null AND have potential variants to choose from
    const hasNoVariantId = (product.variantId === "0" || product.variantId === "" || !product.variantId);
    
    // If it has a specific variantId (not "0" or empty), it's definitely a specific variant/SKU
    if (!hasNoVariantId) {
      return false;
    }
    
    // If it has no variantId, it's only a parent if it's meant to have variants
    // For now, we'll be conservative and treat products with no variantId as selectable SKUs
    // unless we have clear indication they need variant selection
    return false;
  };

  const selectProduct = (product: B2BProduct) => {
    console.log(`🔍 Selecting product ${product.sku}:`, {
      hasVariantId: !!product.variantId && product.variantId !== "0",
      variantId: product.variantId,
      optionValuesCount: product.option_values?.length || 0,
      optionValues: product.option_values
    });
    
    // Detect product type and handle accordingly
    const hasVariants = isParentProduct(product);
    const hasModifiers = product.hasModifiers || (product.modifiers && product.modifiers.length > 0);

    if (hasVariants) {
      // Product has variants - use existing variant modal
      setParentProductForVariants({
        productId: product.productId,
        productName: product.productName,
        image_url: product.image_url
      });
      setVariantModalOpen(true);
      setSearchTerm("");
      setProducts([]);
      setIsExpanded(false);
    } else if (hasModifiers) {
      // Product has modifiers - use new modifier modal
      setParentProductForModifiers({
        productId: product.productId,
        productName: product.productName,
        sku: product.sku,
        price: product.calculated_price || product.price,
        image_url: product.image_url
      });
      setModifierModalOpen(true);
      setSearchTerm("");
      setProducts([]);
      setIsExpanded(false);
    } else {
      // 🔧 ENHANCED: Simple product or variant - preserve option values
      const productWithOptions: B2BProduct = {
        ...product,
        // 🔧 CRITICAL: Ensure variant options are preserved
        option_values: product.option_values || []
      };
      
      // 🔧 VALIDATION: Log variant option preservation
      if (product.variantId && product.variantId !== "0" && product.option_values && product.option_values.length > 0) {
        console.log(`✅ Preserving ${product.option_values.length} variant options for ${product.sku}:`, product.option_values);
      } else if (product.variantId && product.variantId !== "0" && (!product.option_values || product.option_values.length === 0)) {
        console.warn(`⚠️  WARNING: Product ${product.sku} has variantId ${product.variantId} but no option values!`);
      }
      
      onSelectProduct(productWithOptions);
      setSearchTerm("");
      setProducts([]);
      setIsExpanded(false);
    }
  };

  const handleVariantSelection = (selectedVariant: B2BProduct) => {
    // 🔧 ENHANCED: Ensure variant options are preserved when selecting from modal
    const variantWithOptions: B2BProduct = {
      ...selectedVariant,
      option_values: selectedVariant.option_values || []
    };
    
    console.log(`✅ Variant selected from modal:`, {
      sku: selectedVariant.sku,
      variantId: selectedVariant.variantId,
      optionCount: selectedVariant.option_values?.length || 0,
      options: selectedVariant.option_values
    });
    
    onSelectProduct(variantWithOptions);
    setVariantModalOpen(false);
    setParentProductForVariants(null);
  };

  const handleVariantModalClose = () => {
    setVariantModalOpen(false);
    setParentProductForVariants(null);
  };

  const handleModifierSelection = (product: any, modifierSelections: any[]) => {
    // Create enhanced B2BProduct data with modifier selections
    const productWithModifiers: B2BProduct = {
      ...product,
      productId: product.productId,
      variantId: '',
      sku: product.sku,
      productName: product.productName,
      calculated_price: product.price,
      price: product.price,
      inventory_level: 0,
      purchasing_disabled: false,
      minQuantity: 1,
      maxQuantity: 999,
      image_url: product.image_url || '',
      option_values: [],
      // Store modifier selections in the product data
      _modifier_selections: modifierSelections
    };
    
    console.log(`🎨 Product with modifiers selected:`, {
      sku: product.sku,
      modifiers: modifierSelections
    });
    
    onSelectProduct(productWithModifiers);
    setModifierModalOpen(false);
    setParentProductForModifiers(null);
  };

  const handleModifierModalClose = () => {
    setModifierModalOpen(false);
    setParentProductForModifiers(null);
  };

  // 🔧 ENHANCED: Helper function to format variant options for display
  const formatVariantOptions = (optionValues: VariantOption[] | Array<{option_display_name: string; label: string}>) => {
    if (!optionValues || optionValues.length === 0) return '';
    return optionValues.map(opt => {
      // Handle both old and new format
      const displayName = opt.option_display_name || 'Option';
      const label = opt.label || 'Unknown';
      return `${displayName}: ${label}`;
    }).join(', ');
  };
  
  // 🔍 Helper function to validate variant option completeness
  const validateVariantOptions = (product: B2BProduct): boolean => {
    // If product has a specific variantId, it should have option values
    if (product.variantId && product.variantId !== "0" && product.variantId !== "") {
      if (!product.option_values || product.option_values.length === 0) {
        console.warn(`⚠️  Product ${product.sku} has variantId but missing option values`);
        return false;
      }
    }
    return true;
  };
  
  // 🔧 LEGACY: Original format function for backward compatibility
  const formatVariantOptionsLegacy = (options: any[]) => {
    if (!options || options.length === 0) return '';
    return options.map(opt => `${opt.option_display_name}: ${opt.label}`).join(', ');
  };

  const handleFocus = () => {
    setIsExpanded(true);
  };

  const handleBlur = () => {
    // Delay hiding results to allow clicks
    setTimeout(() => {
      if (!searchTerm.trim()) {
        setIsExpanded(false);
        setProducts([]);
      }
    }, 200);
  };

  return (
    <div className="space-y-4 w-full">
      <div className="relative w-full">
        <div className="flex items-center gap-2 w-full">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-muted-foreground" />
            <Input
              placeholder="Search by SKU, barcode, product name, or brand..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onKeyPress={handleKeyPress}
              onFocus={handleFocus}
              onBlur={handleBlur}
              className="pl-10 pr-4 h-11 text-base"
              data-testid="input-product-search"
            />
          </div>
          <Button 
            size="lg" 
            onClick={performSearch}
            disabled={!searchTerm.trim() || searching}
            className="h-11 px-6"
            data-testid="button-search"
          >
            {searching ? <Loader2 className="h-5 w-5 animate-spin" /> : "Search"}
          </Button>
          {searchTerm && (
            <Button 
              size="lg" 
              variant="outline"
              onClick={() => {
                setSearchTerm("");
                setProducts([]);
                setMatchType("");
                setIsExpanded(false);
              }}
              className="h-11"
              data-testid="button-clear-search"
            >
              Clear
            </Button>
          )}
        </div>
        
        {(isExpanded || searchTerm) && (
          <div className="absolute top-full left-0 right-0 z-50 mt-1 bg-background border rounded-lg shadow-lg">
            {searching && (
              <div className="flex items-center justify-center py-6">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                <span className="ml-2 text-sm">Searching...</span>
              </div>
            )}
            
            {!searching && searchTerm && products.length === 0 && (
              <div className="p-4 text-center text-muted-foreground text-sm">
                No products found for "{searchTerm}"
              </div>
            )}
            
            {!searching && products.length > 0 && (
              <div className="space-y-1 max-h-[400px] overflow-y-auto p-2">
                {matchType && (
                  <div className="px-3 py-2 bg-blue-50 dark:bg-blue-950 border-b">
                    <div className="flex items-center gap-2 text-xs">
                      {matchType === 'sku' && <span className="font-medium text-blue-700 dark:text-blue-300">🏷️ Matched by SKU</span>}
                      {matchType === 'barcode' && <span className="font-medium text-blue-700 dark:text-blue-300">📊 Matched by Barcode</span>}
                      {matchType === 'name' && <span className="font-medium text-blue-700 dark:text-blue-300">📝 Matched by Product Name</span>}
                      {matchType === 'brand' && <span className="font-medium text-blue-700 dark:text-blue-300">🏢 Matched by Brand</span>}
                      {matchType === 'keyword' && <span className="font-medium text-blue-700 dark:text-blue-300">🔍 Matched by Keyword</span>}
                      <span className="text-muted-foreground">• {products.length} result{products.length !== 1 ? 's' : ''}</span>
                    </div>
                  </div>
                )}
                {products.map((product) => (
                  <div key={`${product.productId}-${product.variantId}`}>
                    <div
                      className="p-3 rounded hover:bg-accent cursor-pointer transition-colors"
                      onClick={() => selectProduct(product)}
                    >
                      <div className="flex gap-3">
                        {product.image_url && (
                          <img 
                            src={product.image_url} 
                            alt={product.productName}
                            className="w-12 h-12 object-cover rounded"
                          />
                        )}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between">
                            <div className="min-w-0 flex-1">
                              <p className="font-medium text-sm truncate">
                                {product.productName && !/^Variant\s+\S+$/i.test(product.productName.trim())
                                  ? product.productName
                                  : ''}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                SKU: {product.sku}
                              </p>
                              {/* SOH (Stock on Hand) display */}
                              {product.inventory_level !== undefined && (
                                <p className="text-xs text-muted-foreground">
                                  SOH: <span className={product.inventory_level > 0 ? "text-green-600 font-medium" : "text-red-600 font-medium"}>
                                    {product.inventory_level}
                                  </span>
                                </p>
                              )}
                              {/* 🔧 ENHANCED: Better variant option display with validation */}
                              {product.option_values && product.option_values.length > 0 && (
                                <div className="mt-1">
                                  <p className="text-xs text-blue-600 font-medium">
                                    🎨 {formatVariantOptions(product.option_values)}
                                  </p>
                                  {!validateVariantOptions(product) && (
                                    <p className="text-xs text-amber-600">
                                      ⚠️ Variant may be missing option data
                                    </p>
                                  )}
                                </div>
                              )}
                              {/* NEW: Modifier/Variant indicators */}
                              <div className="flex gap-1 mt-1">
                                {isParentProduct(product) && (
                                  <Badge variant="outline" className="text-xs">
                                    <Package className="w-3 h-3 mr-1" />
                                    Variants
                                  </Badge>
                                )}
                                {(product.hasModifiers || (product.modifiers && product.modifiers.length > 0)) && (
                                  <Badge variant="outline" className="text-xs">
                                    <Settings className="w-3 h-3 mr-1" />
                                    Customizable
                                  </Badge>
                                )}
                              </div>
                            </div>
                            <div className="text-right ml-3">
                              <p className="font-medium text-sm">
                                ${product.calculated_price?.toFixed(2) || product.price?.toFixed(2) || '0.00'}
                              </p>
                              {product.calculated_price && product.calculated_price !== product.price && (
                                <p className="text-xs text-muted-foreground line-through">
                                  ${product.price?.toFixed(2)}
                                </p>
                              )}
                              {product.price_source === 'sale' && (
                                <span className="inline-block text-xs font-medium text-red-600 bg-red-50 dark:bg-red-950 dark:text-red-400 rounded px-1 mt-0.5">
                                  Sale
                                </span>
                              )}
                              {product.price_source === 'individual' && (
                                <span className="inline-block text-xs font-medium text-purple-600 bg-purple-50 dark:bg-purple-950 dark:text-purple-400 rounded px-1 mt-0.5">
                                  Customer
                                </span>
                              )}
                              {product.price_source === 'company' && (
                                <span className="inline-block text-xs font-medium text-blue-600 bg-blue-50 dark:bg-blue-950 dark:text-blue-400 rounded px-1 mt-0.5">
                                  Company
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
      
      {/* Variant Selection Modal */}
      {parentProductForVariants && (
        <VariantSelectionModal
          isOpen={variantModalOpen}
          onClose={handleVariantModalClose}
          onSelectVariant={handleVariantSelection}
          parentProduct={parentProductForVariants}
          companyId={companyId}
        />
      )}

      {/* Modifier Selection Modal */}
      {parentProductForModifiers && (
        <ModifierSelectionModal
          isOpen={modifierModalOpen}
          onClose={handleModifierModalClose}
          onSelectProduct={handleModifierSelection}
          parentProduct={parentProductForModifiers}
          companyId={companyId}
        />
      )}
    </div>
  );
}

interface ExtractedData {
  // Customer Information
  buyerName?: string;
  buyerEmail?: string;
  buyerPhone?: string;
  companyName?: string;
  poNumber?: string;
  referenceNumber?: string;
  
  // Billing Address
  billingAddress?: {
    firstName?: string;
    lastName?: string;
    company?: string;
    street?: string;
    street2?: string;
    city?: string;
    state?: string;
    zipCode?: string;
    country?: string;
    phone?: string;
  };
  
  // Shipping Address
  shippingAddress?: {
    firstName?: string;
    lastName?: string;
    company?: string;
    street?: string;
    street2?: string;
    city?: string;
    state?: string;
    zipCode?: string;
    country?: string;
    phone?: string;
  };
  
  // Products
  products?: QuoteLineItem[];
  
  // Additional Fields
  notes?: string;
  customFields?: Record<string, any>;
  
  // Custom Shipping (manual entry when no automatic methods available)
  customShipping?: {
    name: string;
    cost: number;
  };
}

interface B2BCompany {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  addressLine1?: string;
  addressLine2?: string;
  city?: string;
  state?: string;
  zipCode?: string;
  country?: string;
  defaultBillingAddressId?: string;
  defaultShippingAddressId?: string;
}

interface B2BAddress {
  id: string;
  label?: string;
  type: 'billing' | 'shipping' | 'both';
  isDefault?: boolean;
  isDefaultBilling?: boolean;
  isDefaultShipping?: boolean;
  firstName?: string;
  lastName?: string;
  company?: string;
  street?: string;
  street2?: string;
  city?: string;
  state?: string;
  zipCode?: string;
  country?: string;
  phone?: string;
}

// Australian states
const AUSTRALIAN_STATES = [
  { value: "ACT", label: "Australian Capital Territory" },
  { value: "NSW", label: "New South Wales" },
  { value: "NT", label: "Northern Territory" },
  { value: "QLD", label: "Queensland" },
  { value: "SA", label: "South Australia" },
  { value: "TAS", label: "Tasmania" },
  { value: "VIC", label: "Victoria" },
  { value: "WA", label: "Western Australia" }
];

interface ProcessingRule {
  id: string;
  name: string;
  condition: string;
  action: string;
  priority: number;
  enabled: boolean;
}

interface ShippingMethod {
  id: string;
  name: string;
  cost?: number; // Optional for custom methods that require cost input
  estimatedDays?: number;
  type?: string;
  zone?: string;
  provider?: string;
  requiresCost?: boolean; // True for custom methods where user enters cost
  description?: string;
}

interface Quote {
  quoteId: string;
  quoteNumber?: string;
  id?: string;
  
  // BigCommerce B2B API fields
  quoteTitle?: string; // Contains buyer name like "Ronald Byrnes - Successful Trial P/O 44924"
  companyInfo?: {
    companyId?: string;
    companyName?: string;
    companyAddress?: string;
    companyCountry?: string;
    companyState?: string;
    companyCity?: string;
    companyZipCode?: string;
    phoneNumber?: string;
    companyEmail?: string;
    bcId?: number;
  };
  salesRepInfo?: {
    salesRepName?: string;
    salesRepEmail?: string;
    salesRepPhoneNumber?: string;
  };
  
  // Contact information (mapped from BigCommerce B2B API)
  contactInfo?: {
    name?: string;
    email?: string;
    company?: string;
    phone?: string;
  };
  
  // Addresses
  billingAddress?: {
    firstName?: string;
    lastName?: string;
    company?: string;
    street?: string;
    street1?: string;
    street2?: string;
    city?: string;
    state?: string;
    zip?: string;
    zipCode?: string;
    country?: string;
    phone?: string;
    email?: string;
  };
  shippingAddress?: {
    firstName?: string;
    lastName?: string;
    company?: string;
    street?: string;
    street1?: string;
    street2?: string;
    city?: string;
    state?: string;
    zip?: string;
    zipCode?: string;
    country?: string;
    phone?: string;
    email?: string;
  };
  
  // Legacy fields (for backward compatibility)
  buyerName?: string;
  buyerEmail?: string;
  companyName?: string;
  companyId?: string;
  
  poNumber?: string;
  referenceNumber?: string;
  status: 'draft' | 'sent' | 'viewed' | 'accepted' | 'declined' | 'expired' | 'pending';
  
  // Financial details
  grandTotal?: number;
  subtotal?: number;
  shippingTotal?: number;
  taxTotal?: number;
  totalAmount?: number;
  total?: number; // Legacy field
  
  // Dates
  createdAt?: string;
  updatedAt?: string;
  expiresAt?: string;
  expiredAt?: string;
  
  // Products
  productList?: Array<{
    sku: string;
    productId?: number;
    variantId?: number;
    productName?: string;
    basePrice?: number;
    offeredPrice?: number;
    quantity: number;
    discount?: number;
    options?: Array<{
      type?: string;
      optionId?: number;
      optionName?: string;
      optionType?: string;
      optionLabel?: string;
      optionValue?: number;
    }>;
    notes?: string;
    imageUrl?: string;
  }>;
  
  // Legacy products field
  products?: Array<{
    sku: string;
    name: string;
    quantity: number;
    price: number;
  }>;
  
  // Shipping
  shippingMethod?: {
    id?: string;
    b2bId?: string;
    name?: string;
    description?: string;
    cost?: number;
    type?: string;
    isCustom?: boolean;
    estimatedDays?: number;
  };
  
  // Legacy shipping field
  shipping?: {
    method: string;
    cost: number;
  };
  
  // Additional BigCommerce B2B fields
  userEmail?: string;
  channelId?: number;
  currency?: {
    token: string;
    location: string;
    currencyCode: string;
    decimalToken: string;
    decimalPlaces: number;
    thousandsToken: string;
    currencyExchangeRate: string;
  };
}

// Remove duplicate B2BProduct interface - already defined above

// Remove duplicate QuoteLineItem interface - already defined above

export default function B2BQuotes() {
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const { toast } = useToast();
  
  useTitle("B2B Quotes");

  // Early return if authentication is loading
  if (authLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="h-8 w-8 animate-spin mx-auto mb-4" />
          <p>Loading...</p>
        </div>
      </div>
    );
  }

  // Redirect if not authenticated
  if (!isAuthenticated) {
    window.location.href = '/';
    return null;
  }
  
  const [emailText, setEmailText] = useState("");
  const [extractedData, setExtractedData] = useState<ExtractedData>({
    billingAddress: { country: 'Australia' },
    shippingAddress: { country: 'Australia' }
  });
  const [selectedShipping, setSelectedShipping] = useState<string>("");
  const [customShippingCost, setCustomShippingCost] = useState<string>("");
  const [selectedCustomMethod, setSelectedCustomMethod] = useState<string>("");
  const [useCustomShipping, setUseCustomShipping] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState("extract");
  const [isManualMode, setIsManualMode] = useState(false);
  const [sameAsBilling, setSameAsBilling] = useState(false);
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [selectedQuoteForEmail, setSelectedQuoteForEmail] = useState<{
    quoteId: string;
    quoteNumber?: string;
    buyerEmail?: string;
    buyerName?: string;
  } | null>(null);
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>("");
  const [selectedBillingAddressId, setSelectedBillingAddressId] = useState<string>("");
  const [selectedShippingAddressId, setSelectedShippingAddressId] = useState<string>("");
  const [companySearchTerm, setCompanySearchTerm] = useState<string>("");
  const [companyDropdownOpen, setCompanyDropdownOpen] = useState(false);
  const [billingAddressOpen, setBillingAddressOpen] = useState(false);
  const [shippingAddressOpen, setShippingAddressOpen] = useState(false);
  
  // Bulk actions state
  const [selectedQuotes, setSelectedQuotes] = useState<Set<string>>(new Set());
  const [showBulkActions, setShowBulkActions] = useState(false);
  
  // Search and filter state
  const [searchTerm, setSearchTerm] = useState("");
  const [companyFilter, setCompanyFilter] = useState("all");
  
  // Edit mode state
  const [editingQuoteId, setEditingQuoteId] = useState<string | null>(null);
  
  // Function to load quote data for editing - USE EXISTING DETAILED DATA
  const loadQuoteForEditing = (quote: any) => {
    try {
      console.log('=== STARTING QUOTE LOADING FOR EDITING ===');
      console.log('Raw quote object:', JSON.stringify(quote, null, 2));
      
      // CRITICAL: Access details field OR fallback to basic quote data
      // Some quotes have rich details field, others have data in the main quote object
      const quoteDetails = quote.details || quote;
      
      console.log('📝 Using quote details (with fallback):', {
        hasDetailsField: !!quote.details,
        contactInfoPresent: !!(quoteDetails.contactInfo && Object.keys(quoteDetails.contactInfo).length > 0),
        companyInfoPresent: !!(quoteDetails.companyInfo && Object.keys(quoteDetails.companyInfo).length > 0),
        productListLength: quoteDetails.productList?.length || 0
      });
      console.log('Current extractedData before loading:', extractedData);
      
      // Extract contact information from complete BigCommerce quote details
      let buyerName = '';
      let buyerEmail = '';
      let companyName = '';
      let companyPhone = '';
      let companyId = '';

      console.log('Extracting from complete quote details structure');
      console.log('contactInfo:', quoteDetails.contactInfo || {});
      console.log('companyInfo:', quoteDetails.companyInfo || {});
      console.log('billingAddress:', quoteDetails.billingAddress || {});

      // Extract from contactInfo first (per BigCommerce documentation)
      if (quoteDetails.contactInfo) {
        buyerName = quoteDetails.contactInfo.name || '';
        buyerEmail = quoteDetails.contactInfo.email || '';
        companyName = quoteDetails.contactInfo.companyName || '';
        companyPhone = quoteDetails.contactInfo.phoneNumber || '';
      }

      // Extract from companyInfo (primary source for company details)
      if (quoteDetails.companyInfo) {
        companyId = quoteDetails.companyInfo.companyId || quoteDetails.companyInfo.bcId || '';
        if (!companyName) companyName = quoteDetails.companyInfo.companyName || '';
        if (!companyPhone) companyPhone = quoteDetails.companyInfo.phoneNumber || '';
        // Don't fallback to company email - keep contact person's email only
      }

      // Use billingAddress as fallback for contact information
      if (quoteDetails.billingAddress) {
        if (!buyerName) {
          buyerName = `${quoteDetails.billingAddress.firstName || ''} ${quoteDetails.billingAddress.lastName || ''}`.trim();
        }
        if (!buyerEmail) {
          buyerEmail = quoteDetails.billingAddress.email || '';
        }
        if (!companyPhone) {
          companyPhone = quoteDetails.billingAddress.phoneNumber || '';
        }
      }

      // Try extracting buyer name from quote title as last resort
      if (!buyerName && quoteDetails.quoteTitle) {
        const titleParts = quoteDetails.quoteTitle.split(' - ');
        buyerName = titleParts[0] || quoteDetails.quoteTitle;
      }
      
      console.log('Extracted contact details from complete quote data:', { buyerName, buyerEmail, companyName, companyPhone, companyId });
      
      // Prepare billing address data
      let billingAddress = {
        firstName: '',
        lastName: '',
        company: companyName,
        street: '',
        street2: '',
        city: '',
        state: '',
        zipCode: '',
        country: 'Australia',
        phone: companyPhone
      };

      if (quoteDetails.billingAddress) {
        const billing = quoteDetails.billingAddress;
        console.log('Mapping billing address from complete quote:', billing);
        billingAddress = {
          firstName: billing.firstName || '',
          lastName: billing.lastName || '',
          company: billing.company || companyName,
          street: billing.address || '',
          street2: billing.apartment || '',
          city: billing.city || '',
          state: billing.state || '',
          zipCode: billing.zipCode || '',
          country: billing.country || 'Australia',
          phone: billing.phoneNumber || billing.phone || companyPhone
        };
      }

      // Prepare shipping address data
      let shippingAddress = {
        firstName: '',
        lastName: '',
        company: companyName,
        street: '',
        street2: '',
        city: '',
        state: '',
        zipCode: '',
        country: 'Australia',
        phone: companyPhone
      };

      if (quoteDetails.shippingAddress) {
        const shipping = quoteDetails.shippingAddress;
        console.log('Mapping shipping address from complete quote:', shipping);
        shippingAddress = {
          firstName: shipping.firstName || '',
          lastName: shipping.lastName || '',
          company: shipping.company || companyName,
          street: shipping.address || '',
          street2: shipping.apartment || '',
          city: shipping.city || '',
          state: shipping.state || '',
          zipCode: shipping.zipCode || '',
          country: shipping.country || 'Australia',
          phone: shipping.phoneNumber || shipping.phone || companyPhone
        };
      }
      
      // CRITICAL: Use companyInfo address when quote addresses are incomplete
      if (quoteDetails.companyInfo && Object.keys(quoteDetails.companyInfo).length > 0) {
        const companyInfo = quoteDetails.companyInfo;
        console.log('🏢 Using company address to enhance incomplete quote addresses:', companyInfo);
        
        // Override shipping address with company data when quote address is empty/incomplete
        if (!shippingAddress.street || shippingAddress.street.trim() === '') {
          console.log('🔄 Replacing empty shipping address with company address');
          shippingAddress = {
            firstName: buyerName.split(' ')[0] || '',
            lastName: buyerName.split(' ').slice(1).join(' ') || '',
            company: companyInfo.companyName || '',
            street: companyInfo.companyAddress || '',
            street2: '',
            city: companyInfo.companyCity || '',
            state: companyInfo.companyState || '',
            zipCode: companyInfo.companyZipCode || '',
            country: companyInfo.companyCountry || 'Australia',
            phone: companyInfo.phoneNumber || ''
          };
        }
        
        // Override billing address with company data when quote address is empty/incomplete  
        if (!billingAddress.street || billingAddress.street.trim() === '') {
          console.log('🔄 Replacing empty billing address with company address');
          billingAddress = {
            firstName: buyerName.split(' ')[0] || '',
            lastName: buyerName.split(' ').slice(1).join(' ') || '',
            company: companyInfo.companyName || '',
            street: companyInfo.companyAddress || '',
            street2: '',
            city: companyInfo.companyCity || '',
            state: companyInfo.companyState || '',
            zipCode: companyInfo.companyZipCode || '',
            country: companyInfo.companyCountry || 'Australia',
            phone: companyInfo.phoneNumber || ''
          };
        }
        
        console.log('✅ Enhanced addresses:', {
          shippingComplete: !!shippingAddress.street,
          billingComplete: !!billingAddress.street
        });
      }
      
      // Prepare products list from complete quote details
      let items: any[] = [];
      if (quoteDetails.productList && quoteDetails.productList.length > 0) {
        console.log('🔍 DEBUGGING PRODUCT DATA FROM QUOTE:');
        console.log('Products count:', quoteDetails.productList.length);
        console.log('Raw product data:', JSON.stringify(quoteDetails.productList, null, 2));
        
        // Check what fields are actually available
        const sampleProduct = quoteDetails.productList[0];
        console.log('Available product fields:', Object.keys(sampleProduct));
        console.log('productName field:', sampleProduct.productName);
        console.log('name field:', sampleProduct.name);
        console.log('description field:', sampleProduct.description);
        
        items = quoteDetails.productList.map((product: any) => {
          // Enhanced product description extraction from all available fields
          let productDescription = product.productName || product.name || product.description || product.title || '';

          // Discard BC auto-generated "Variant {SKU}" names — they are not the real product name
          if (productDescription && /^Variant\s+\S+$/i.test(productDescription.trim())) {
            console.log(`⚠️ Discarding BC auto-name "${productDescription}" for SKU ${product.sku}`);
            productDescription = '';
          }

          if (!productDescription) {
            productDescription = `Product ${product.sku}`;
          }
          
          // Check if we have a URL path that might contain more descriptive info
          if (product.productUrl && productDescription === `Product ${product.sku}`) {
            // Extract product name from URL (e.g., "/hugo-offset-handle-cane-rose/" -> "Hugo Offset Handle Cane Rose")
            const urlPath = product.productUrl.replace(/^\/|\/$/g, ''); // Remove leading/trailing slashes
            const urlName = urlPath.split('-').map((word: string) => 
              word.charAt(0).toUpperCase() + word.slice(1)
            ).join(' ');
            if (urlName && urlName !== product.sku) {
              productDescription = urlName;
              console.log(`✅ Enhanced product name from URL: ${product.sku} -> ${productDescription}`);
            }
          }
          
          console.log(`📦 Product ${product.sku}:`, {
            originalName: product.productName,
            enhancedDescription: productDescription,
            price: product.offeredPrice || product.price || product.basePrice,
            quantity: product.quantity
          });

          // Normalise image URL — BC B2B quote API may use either casing
          const resolvedImageUrl = product.imageUrl || product.image_url || '';
          
          return {
            sku: product.sku || '',
            name: productDescription, // CRITICAL: UI expects 'name' field for display
            description: productDescription, // Keep description for compatibility
            quantity: product.quantity || 1,
            unitPrice: product.offeredPrice || product.price || product.basePrice || 0,
            price: product.offeredPrice || product.price || product.basePrice || 0, // UI expects 'price' field
            notes: product.notes || '',
            productId: product.productId || '',
            variantId: product.variantId || '',
            // Keep complete BigCommerce product data for UI display
            b2bProductData: {
              ...product,
              image_url: resolvedImageUrl,
              description: productDescription,
              name: productDescription,
              price: product.offeredPrice || product.price || product.basePrice || 0
            }
          };
        });
        
        console.log('Mapped products with enhanced data:', items.map(item => ({
          sku: item.sku,
          description: item.description, 
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          hasB2BData: !!item.b2bProductData
        })));
      }
      
      // Handle shipping method selection from complete quote details
      if (quoteDetails.shippingMethod && Object.keys(quoteDetails.shippingMethod).length > 0) {
        console.log('Setting shipping method from complete quote:', quoteDetails.shippingMethod);
        
        // Check if it's a custom shipping method
        if (quoteDetails.shippingMethod.type === 'custom' || quoteDetails.shippingMethod.isCustom) {
          setUseCustomShipping(true);
          setSelectedCustomMethod(quoteDetails.shippingMethod.id || quoteDetails.shippingMethod.b2bId || '');
          setCustomShippingCost(quoteDetails.shippingMethod.cost?.toString() || '0');
        } else {
          setUseCustomShipping(false);
          setSelectedShipping(quoteDetails.shippingMethod.id || quoteDetails.shippingMethod.b2bId || '');
        }
      }
      
      // Set selected company ID from complete quote details
      if (companyId) {
        console.log('Setting company ID from quote details:', companyId);
        setSelectedCompanyId(companyId.toString());
      }
      
      // referenceNumber = poNumber = quoteTitle (all the same value)
      const refNumber = quoteDetails.referenceNumber || quoteDetails.poNumber || quoteDetails.quoteTitle || '';
      console.log('📝 [Quote Load] referenceNumber/poNumber/quoteTitle resolved to:', refNumber);
      
      // Extract notes from quote details
      const quoteNotes = quoteDetails.notes || '';
      console.log('📝 [Quote Load] Notes from quote:', quoteNotes);
      
      // SINGLE STATE UPDATE - Consolidate all data extraction into one update  
      // FORCE COMPLETE RESET to ensure clean state for new quote
      setExtractedData({
        buyerName: buyerName,
        buyerEmail: buyerEmail,
        companyName: companyName,
        buyerPhone: companyPhone,
        billingAddress: billingAddress,
        shippingAddress: shippingAddress,
        products: items,
        poNumber: refNumber,
        referenceNumber: refNumber,
        notes: quoteNotes
      });
      
      console.log('Single state update completed with:', { 
        contactInfo: { buyerName, buyerEmail, companyName, companyPhone },
        productsCount: items.length, // FIXED: Now using products field
        referenceNumbers: { refNumber },
        notes: quoteNotes,
        shippingData: quoteDetails.shippingMethod
      });
      
      console.log('🛒 Final product list for UI:', items);
      
      // DEBUG: Check shipping method data availability
      console.log('🚛 Shipping method from quote:', quoteDetails.shippingMethod);
      console.log('🚛 Has shipping method?', !!(quoteDetails.shippingMethod && Object.keys(quoteDetails.shippingMethod).length > 0));
      
      // DEBUG: Check what the extractedData state will look like AFTER update
      console.log('📋 About to update extractedData with:', {
        hasProducts: items.length > 0,
        firstProduct: items[0],
        contactEmail: buyerEmail,
        companyName: companyName
      });
      
      // Set editing mode FIRST - preserve quote ID so we UPDATE instead of creating a duplicate
      const resolvedQuoteId = quoteDetails.quoteId?.toString() || quote.quoteId?.toString() || quote.id?.toString();
      console.log(`📝 [Quote Load] Setting editingQuoteId to: ${resolvedQuoteId} (will use PUT for updates)`);
      setEditingQuoteId(resolvedQuoteId);
      
      // Set company ID in dropdown  
      if (companyId) {
        console.log('Setting company ID from quote details:', companyId);
        setSelectedCompanyId(companyId.toString());
      }
      
      // Store shipping method for later configuration (AFTER state reset)
      const shippingMethodToSet = quoteDetails.shippingMethod && Object.keys(quoteDetails.shippingMethod).length > 0 
        ? quoteDetails.shippingMethod 
        : null;
      
      // CRITICAL: Set shipping method AFTER main data update to prevent conflicts
      setTimeout(() => {
        // Reset shipping state first
        setSelectedShipping("");
        setSelectedCustomMethod("");  
        setCustomShippingCost("");
        setUseCustomShipping(false);
        setShippingRatesError("");
        
        // Configure shipping from quote data
        if (shippingMethodToSet) {
          console.log('🚛 Configuring shipping from quote (delayed):', shippingMethodToSet);
          
          if (shippingMethodToSet.type === 'custom' || shippingMethodToSet.isCustom) {
            console.log('🎯 Setting CUSTOM shipping method (delayed)');
            const methodId = shippingMethodToSet.id || shippingMethodToSet.b2bId || '';
            const methodCost = shippingMethodToSet.cost?.toString() || '0';
            
            setUseCustomShipping(true);
            setSelectedCustomMethod(methodId);
            setCustomShippingCost(methodCost);
            
            console.log('✅ Custom shipping configured (delayed):', {
              useCustomShipping: true,
              selectedCustomMethod: methodId,
              customShippingCost: methodCost,
              methodDescription: shippingMethodToSet.description || shippingMethodToSet.name
            });
          } else {
            console.log('🎯 Setting STANDARD shipping method (delayed)');
            const methodId = shippingMethodToSet.id || shippingMethodToSet.b2bId || '';
            setSelectedShipping(methodId);
            console.log('✅ Standard shipping configured (delayed):', methodId);
          }
        }
        
        // Switch to review tab
        setActiveTab("review");
        console.log('📋 Switched to review tab after all state updates');
        
        // Force a final check of current extractedData state
        setTimeout(() => {
          console.log('🔍 FORCING STATE CHECK - Current extractedData:', extractedData);
          console.log('🔍 Products in state:', extractedData.products?.length || 'NONE');
          console.log('🔍 First product details:', extractedData.products?.[0]);
          
          // DEBUG: Check button disable conditions
          const hasEmail = !!extractedData.buyerEmail;
          const hasProducts = !!(extractedData.products && extractedData.products.length > 0);
          const hasShipping = !!(selectedShipping || useCustomShipping || extractedData.customShipping?.name);
          
          console.log('🔘 BUTTON DISABLE CONDITIONS:');
          console.log('  - Has email:', hasEmail, '(email:', extractedData.buyerEmail, ')');
          console.log('  - Has products:', hasProducts, '(count:', extractedData.products?.length || 0, ')');
          console.log('  - Has shipping:', hasShipping, '(selectedShipping:', selectedShipping, 'useCustomShipping:', useCustomShipping, 'customShipping:', extractedData.customShipping?.name, ')');
          console.log('  - Button should be ENABLED:', hasEmail && hasProducts && hasShipping);
        }, 50);
      }, 200);
      
      // Log final extracted data for debugging
      console.log('=== QUOTE LOADING COMPLETED ===');
      console.log('✅ Products loaded:', items.length, 'items');
      console.log('✅ Company ID set:', companyId);
      console.log('✅ Contact email:', buyerEmail);
      
      toast({
        title: "Quote Loaded for Editing",
        description: `Quote ${quoteDetails.quoteNumber} is now loaded in the review tab for editing. All details have been populated.`
      });
      
    } catch (error) {
      console.error('Error loading quote for editing:', error);
      toast({
        title: "Error Loading Quote",
        description: "Failed to load quote data for editing. Please try again.",
        variant: "destructive"
      });
    }
  };

  // Bulk selection helpers
  const handleSelectQuote = (quoteId: string, checked: boolean) => {
    const newSelected = new Set(selectedQuotes);
    if (checked) {
      newSelected.add(quoteId);
    } else {
      newSelected.delete(quoteId);
    }
    setSelectedQuotes(newSelected);
    setShowBulkActions(newSelected.size > 0);
  };

  const handleSelectAll = (availableQuotes: Quote[]) => {
    if (availableQuotes && availableQuotes.length > 0) {
      const allQuoteIds = new Set(availableQuotes.map(quote => quote.quoteId || quote.id || ''));
      setSelectedQuotes(allQuoteIds);
      setShowBulkActions(true);
    }
  };

  const handleSelectNone = () => {
    setSelectedQuotes(new Set());
    setShowBulkActions(false);
  };

  // These will be defined after the quotes query


  // Helper function to fetch variant options by SKU
  const fetchVariantOptionsBySku = async (sku: string): Promise<any[]> => {
    try {
      console.log(`🔍 Fetching variant options for SKU: ${sku}`);
      const response = await fetch(`/api/products/search?searchTerm=${encodeURIComponent(sku)}&limit=1`);
      
      if (!response.ok) {
        console.log(`⚠️ Could not find product for SKU ${sku}`);
        return [];
      }

      const products = await response.json();
      if (products && products.length > 0) {
        const product = products[0];
        
        // Check if this is the exact SKU match and has variant options
        if (product.sku === sku && product.option_values && product.option_values.length > 0) {
          console.log(`✅ Found ${product.option_values.length} variant options for SKU ${sku}`);
          return product.option_values;
        } else if (product.sku === sku) {
          console.log(`ℹ️ SKU ${sku} is a simple product without variants`);
          return [];
        }
      }

      console.log(`ℹ️ No variant options found for SKU ${sku}`);
      return [];
    } catch (error) {
      console.error(`Error fetching variant options for SKU ${sku}:`, error);
      return [];
    }
  };

  // Extract data from email using OpenAI
  const extractMutation = useMutation({
    mutationFn: async (emailText: string) => {
      const response = await fetch("/api/b2b-quotes/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ emailContent: emailText }),
      });
      if (!response.ok) throw new Error("Failed to extract data");
      return response.json();
    },
    onSuccess: async (data) => {
      if (data.extractedData) {
        // Fetch variant options for any extracted products with SKUs but no options
        if (data.extractedData.products && data.extractedData.products.length > 0) {
          const enhancedProducts = await Promise.all(
            data.extractedData.products.map(async (product: any) => {
              // If product has SKU but no b2bProductData with options, try to fetch them
              if (product.sku && (!product.b2bProductData?.option_values || product.b2bProductData.option_values.length === 0)) {
                console.log(`🔍 Product ${product.sku} extracted without options - fetching variant options...`);
                const variantOptions = await fetchVariantOptionsBySku(product.sku);
                
                if (variantOptions.length > 0) {
                  console.log(`✅ Found ${variantOptions.length} options for SKU ${product.sku}`);
                  return {
                    ...product,
                    b2bProductData: {
                      ...product.b2bProductData,
                      option_values: variantOptions
                    }
                  };
                }
              }
              return product;
            })
          );
          
          // Update extracted data with enhanced products
          data.extractedData.products = enhancedProducts;
        }
        
        setExtractedData(data.extractedData);
        
        // Reset address selections when new data is extracted
        setSelectedBillingAddressId("");
        setSelectedShippingAddressId("");
        
        // Reset editing state for fresh extractions — ensures new email text starts clean.
        // The queue load path (loadQuoteForEditing) sets editingQuoteId AFTER extraction
        // completes, so resetting here is safe for queue flow.
        // Delete any orphaned temp shipping-calc quote from BigCommerce.
        // If the user already saved the quote, tempQuoteId will have been cleared in
        // the onSuccess handler, so this only fires for unsaved/abandoned temp quotes.
        if (tempQuoteId) {
          console.log(`🗑️ [Quote Extract] Deleting unsaved temp quote ${tempQuoteId} from BigCommerce`);
          fetch(`/api/b2b-quotes/${tempQuoteId}`, { method: 'DELETE' }).catch(err =>
            console.warn('Failed to delete temp quote:', err)
          );
        }
        setEditingQuoteId(null);
        setTempQuoteId(null);
        console.log('📝 [Quote Extract] Reset editingQuoteId and tempQuoteId for fresh extraction');
        
        // Note: Company auto-matching is handled by useEffect below
        // We reset selectedCompanyId here to trigger the auto-match logic
        setSelectedCompanyId("");
        
        // Check for extraction warnings (missing products)
        const summary = data.extractedData.extractionSummary;
        if (summary && !summary.extractionSuccess) {
          setExtractionWarnings(summary);
          setShowExtractionWarnings(true);
          
          toast({
            title: "Data Extracted with Warnings",
            description: `${summary.productsFound} products found, ${summary.productsMissing} missing. Review missing products below.`,
            variant: "default",
          });
        } else {
          toast({
            title: "Data Extracted Successfully",
            description: "All quote information extracted successfully",
          });
        }
        
        setActiveTab("review");
      }
    },
    onError: (error) => {
      toast({
        title: "Extraction Failed",
        description: error instanceof Error ? error.message : "Failed to extract data",
        variant: "destructive",
      });
    },
  });

  // Fetch B2B custom shipping methods (always available)
  const { data: customShippingMethods = [], isLoading: customMethodsLoading } = useQuery<ShippingMethod[]>({
    queryKey: ["/api/b2b/custom-shipping-methods"],
    queryFn: async () => {
      console.log("=== Fetching B2B Custom Shipping Methods ===");
      console.log("Endpoint: /api/b2b/custom-shipping-methods");
      console.log("Time:", new Date().toISOString());
      
      const response = await fetch("/api/b2b/custom-shipping-methods");
      console.log("Response Status:", response.status);
      
      if (!response.ok) {
        console.error("Custom shipping methods fetch failed:", response.status);
        return [];
      }
      
      const data = await response.json();
      console.log("Custom Shipping Methods Response:", data);
      console.log("Methods Count:", Array.isArray(data) ? data.length : 0);
      
      if (Array.isArray(data) && data.length === 0) {
        console.warn("No custom shipping methods configured in BigCommerce B2B");
        console.log("Please check: Settings > Quotes > Custom Shipping in B2B control panel");
      }
      
      return data;
    },
    staleTime: 5 * 60 * 1000 // Cache for 5 minutes
  });

  // State for B2B shipping rates
  const [shippingRates, setShippingRates] = useState<ShippingMethod[]>([]);
  const [isLoadingShippingRates, setIsLoadingShippingRates] = useState(false);
  const [tempQuoteId, setTempQuoteId] = useState<string | null>(null);
  const [shippingRatesError, setShippingRatesError] = useState<string | null>(null);
  const [invalidProducts, setInvalidProducts] = useState<any[]>([]);
  const [showProductErrors, setShowProductErrors] = useState(false);
  const [extractionWarnings, setExtractionWarnings] = useState<any>(null);
  const [showExtractionWarnings, setShowExtractionWarnings] = useState(false);

  // Function to reset all form data and start a new quote
  const handleNewQuote = () => {
    // Reset all form state to initial values
    setEmailText("");
    setExtractedData({
      billingAddress: { country: 'Australia' },
      shippingAddress: { country: 'Australia' }
    });
    setSelectedShipping("");
    setCustomShippingCost("");
    setSelectedCustomMethod("");
    setUseCustomShipping(false);
    setIsManualMode(false);
    setSameAsBilling(false);
    setEmailModalOpen(false);
    setSelectedQuoteForEmail(null);
    setSelectedCompanyId("");
    setSelectedBillingAddressId("");
    setSelectedShippingAddressId("");
    setCompanySearchTerm("");
    setCompanyDropdownOpen(false);
    setSelectedQuotes(new Set());
    setShowBulkActions(false);
    setSearchTerm("");
    setCompanyFilter("all");
    setEditingQuoteId(null);
    setShippingRates([]);
    if (tempQuoteId) {
      console.log(`🗑️ [New Quote] Deleting unsaved temp quote ${tempQuoteId} from BigCommerce`);
      fetch(`/api/b2b-quotes/${tempQuoteId}`, { method: 'DELETE' }).catch(err =>
        console.warn('Failed to delete temp quote:', err)
      );
    }
    setTempQuoteId(null);
    setShippingRatesError(null);
    setInvalidProducts([]);
    setShowProductErrors(false);
    setExtractionWarnings(null);
    setShowExtractionWarnings(false);
    
    // Switch to the Extract/Create tab
    setActiveTab("extract");
    
    toast({
      title: "New Quote Started",
      description: "All forms have been cleared. Ready to create a new quote.",
    });
  };

  // Function to fetch B2B shipping rates using proper B2B Edition API
  const fetchB2BShippingRates = async () => {
    console.log("=== Fetching B2B Shipping Rates (New Implementation) ===");
    
    // Enhanced validation with specific field guidance
    const validationErrors = [];
    
    // Check shipping address fields
    if (!extractedData.shippingAddress?.street) {
      validationErrors.push("• Street address is required");
    }
    if (!extractedData.shippingAddress?.city) {
      validationErrors.push("• City is required");
    }
    if (!extractedData.shippingAddress?.state) {
      validationErrors.push("• State/Province is required");
    }
    if (!extractedData.shippingAddress?.zipCode) {
      validationErrors.push("• Postal code is required");
    }
    if (!extractedData.shippingAddress?.country) {
      validationErrors.push("• Country is required");
    }
    
    // Check contact information
    if (!extractedData.buyerEmail) {
      validationErrors.push("• Customer email is required");
    }
    
    // Check products
    if (!extractedData.products || extractedData.products.length === 0) {
      validationErrors.push("• At least one product is required");
    }
    
    if (validationErrors.length > 0) {
      const errorMessage = "Cannot calculate shipping rates:\n\n" + validationErrors.join("\n") + 
        "\n\nPlease complete the missing information and try again.";
      setShippingRatesError(errorMessage);
      return;
    }

    // In manual mode, require a company to be selected
    // In auto extraction mode, company info might be in extracted data
    if (isManualMode && !selectedCompanyId) {
      setShippingRatesError("Please select a B2B company first");
      return;
    }

    setIsLoadingShippingRates(true);
    setShippingRatesError(null);
    setShippingRates([]);

    try {
      // Step 1: Create temporary B2B quote
      console.log("=== B2B Calculated Shipping Methods Request ===");
      console.log("Step 1: Creating temporary B2B quote for shipping calculation");
      console.log("Products:", extractedData.products?.length || 0);
      console.log("Shipping to:", extractedData.shippingAddress?.city, extractedData.shippingAddress?.state);
      console.log("Endpoint: /api/b2b/quotes/create-for-shipping");
      
      // Use selectedCompanyId in manual mode, or null in auto extraction mode
      // B2B API can create temporary quotes without companyId for shipping calculation
      const quoteData = {
        companyId: selectedCompanyId || null, // Can be null for temporary shipping quotes
        customerId: null,
        existingQuoteId: editingQuoteId || null, // Pass existing quote ID to update instead of creating new one
        lineItems: (extractedData.products || []).map(p => {
          const lineItem: any = {
            productId: (p as any).b2bProductData?.productId || (p as any).productId || p.sku,
            variantId: (p as any).b2bProductData?.variantId || (p as any).variantId || null,
            sku: p.sku,
            bigcommerce_id: (p as any).productId || (p as any).b2bProductData?.productId,
            quantity: p.quantity || 1,
            price: p.price
          };

          // 🔧 CRITICAL FIX: Include variant option values for B2B API
          const b2bData = (p as any).b2bProductData;
          if (b2bData?.option_values && b2bData.option_values.length > 0) {
            lineItem.options = b2bData.option_values.map((opt: VariantOption) => ({
              optionId: opt.option_id,
              optionValueId: opt.id,
              optionDisplayName: opt.option_display_name,
              optionLabel: opt.label
            }));
            console.log(`✅ Added ${lineItem.options.length} variant options for ${p.sku}:`, lineItem.options);
          }

          // Include modifier selections if present
          const modifierSelections = (p as any).option_selections || b2bData?._modifier_selections;
          if (modifierSelections && modifierSelections.length > 0) {
            lineItem.option_selections = modifierSelections.map((selection: ModifierSelection) => ({
              option_id: parseInt(selection.option_id.toString()),
              option_value: selection.option_value
            }));
            console.log(`✅ Added ${lineItem.option_selections.length} modifier selections for ${p.sku}`);
          }

          return lineItem;
        }),
        billingAddress: {
          firstName: 'Quote',
          lastName: 'Request',
          company: extractedData.billingAddress?.company || '',
          street: extractedData.billingAddress?.street || '',
          street2: extractedData.billingAddress?.street2 || '',
          city: extractedData.billingAddress?.city || '',
          state: extractedData.billingAddress?.state || '',
          zipCode: extractedData.billingAddress?.zipCode || '',
          country: extractedData.billingAddress?.country || 'Australia',
          email: 'quote@example.com'
        },
        shippingAddress: {
          firstName: 'Quote',
          lastName: 'Request',
          company: '',
          // FIX: Added optional chaining (?.) and fallbacks to prevent undefined errors
          street: extractedData.shippingAddress?.street || '',
          street2: extractedData.shippingAddress?.street2 || '',
          city: extractedData.shippingAddress?.city || '',
          state: extractedData.shippingAddress?.state || '',
          zipCode: extractedData.shippingAddress?.zipCode || '',
          country: extractedData.shippingAddress?.country || 'Australia'
        }
      };

      const createQuoteResponse = await fetch('/api/b2b/quotes/create-for-shipping', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(quoteData)
      });

      console.log("Create Response Status:", createQuoteResponse.status);
      
      if (!createQuoteResponse.ok) {
        const error = await createQuoteResponse.json().catch(() => ({ message: 'Failed to create temporary quote' }));
        console.error("Quote creation failed:", error);
        
        // Handle enhanced error details from backend
        if (error.details && error.details.productList) {
          console.log("🔍 Enhanced error details available:", error.details);
          
          // Build detailed error message with product information
          let detailedMessage = error.message + "\n\n";
          detailedMessage += "🚨 PROBLEMATIC PRODUCTS:\n";
          
          error.details.productList.forEach((product: any, index: number) => {
            detailedMessage += `${index + 1}. SKU: ${product.sku} | ID: ${product.productId} | $${product.price}\n`;
          });
          
          detailedMessage += "\n💡 TROUBLESHOOTING STEPS:\n";
          if (error.details.troubleshooting) {
            error.details.troubleshooting.forEach((step: string, index: number) => {
              detailedMessage += `${index + 1}. ${step}\n`;
            });
          }
          
          detailedMessage += "\nTIP: Use 'Custom Shipping' to bypass product verification and manually enter shipping costs.";
          
          console.log("🔍 Built detailed error message:", detailedMessage);
          setShippingRatesError(detailedMessage);
          return;
        }
        
        // Handle legacy error for products not found in store
        if (error.error === "PRODUCTS_NOT_FOUND" && error.invalidProducts) {
          console.error("🚨 Products not found in BigCommerce:", error.invalidProducts);
          setInvalidProducts(error.invalidProducts);
          setShowProductErrors(true);
          setShippingRatesError("Some products are not available in the store. Please review and fix the products below.");
          return;
        }
        
        throw new Error(error.message || 'Failed to create temporary quote');
      }

      const { quoteId } = await createQuoteResponse.json();
      console.log(`Step 1 Complete: Quote ID for shipping calc: ${quoteId} (editingQuoteId was: ${editingQuoteId || 'none'})`);
      setTempQuoteId(quoteId);
      
      // CRITICAL: If we didn't have an editingQuoteId, promote the newly created
      // quote so the final save updates it (PUT) instead of creating a duplicate (POST).
      if (!editingQuoteId && quoteId) {
        console.log(`📝 [Quote Flow] Promoting temp quote ${quoteId} to editingQuoteId to prevent duplicate creation`);
        setEditingQuoteId(quoteId.toString());
      }

      // Step 2: Fetch calculated shipping methods using the quote ID
      console.log("Step 2: Fetching calculated shipping methods for quote");
      console.log(`Endpoint: /api/b2b/quotes/${quoteId}/shipping-rates`);
      
      const shippingRatesResponse = await fetch(`/api/b2b/quotes/${quoteId}/shipping-rates`);
      
      console.log("Rates Response Status:", shippingRatesResponse.status);
      
      if (!shippingRatesResponse.ok) {
        const error = await shippingRatesResponse.json().catch(() => ({ message: 'Failed to fetch shipping rates' }));
        console.error("🚨 SHIPPING RATES API FAILURE - DETAILED DEBUG:");
        console.error("- Status:", shippingRatesResponse.status, shippingRatesResponse.statusText);
        console.error("- Quote ID:", quoteId);
        console.error("- Endpoint:", `/api/b2b/quotes/${quoteId}/shipping-rates`);
        console.error("- Error Response:", error);
        
        // Create detailed error message for UI
        const debugDetails = error.details ? {
          endpoint: error.details.primaryEndpoint || error.details.endpoint,
          status: error.details.primaryStatus || shippingRatesResponse.status,
          errorType: error.error || 'API Error',
          troubleshooting: error.details.troubleshooting || [],
          quoteId: error.details.quoteId || quoteId,
          cartId: error.details.cartId,
          allEndpointsFailed: error.details.allEndpointsFailed
        } : null;
        
        const detailedError = debugDetails ? 
          `API Error: ${debugDetails.errorType}\n` +
          `Endpoint: ${debugDetails.endpoint}\n` +
          `Status: ${debugDetails.status}\n` +
          `Quote ID: ${debugDetails.quoteId}\n` +
          `Cart ID: ${debugDetails.cartId || 'None'}\n` +
          `All endpoints failed: ${debugDetails.allEndpointsFailed}\n\n` +
          `Troubleshooting:\n${debugDetails.troubleshooting.map((step: string, i: number) => `${i + 1}. ${step}`).join('\n')}` :
          error.message || 'Failed to fetch shipping rates';
        
        throw new Error(detailedError);
      }

      const rates = await shippingRatesResponse.json();
      console.log(`Step 2 Complete: Received ${rates.length} shipping methods`);
      console.log("Shipping Methods:", rates);
      
      if (rates.length > 0 && rates[0].type !== 'manual') {
        console.log("Available calculated rates:", rates.map((r: ShippingMethod) => `${r.name}: $${r.cost}`).join(", "));
      } else {
        console.log("No calculated rates available, manual entry required");
      }
      
      setShippingRates(rates);
      
      // Step 3: Do NOT clean up the quote - it will be reused for the final save.
      // The quote created/updated in Step 1 becomes the actual quote that gets
      // updated with final details (shipping, notes, etc.) when the user clicks Save.
      // Deleting it here would force creation of a duplicate quote.
      console.log(`📝 [Quote Flow] Step 3: Skipping cleanup - quote ${quoteId} will be reused for final save via editingQuoteId`);
      
    } catch (error: any) {
      console.error("🚨 B2B SHIPPING RATES ERROR CAPTURED:", error);
      
      // Check if this is an enhanced error with detailed product information
      if (error.message && error.message.includes('PROBLEMATIC PRODUCTS:')) {
        // Display the detailed error information as-is
        setShippingRatesError(error.message);
        return;
      }
      
      // Map different error types to user-friendly messages with actionable guidance
      let userMessage = "";
      
      if (error.message.includes('Network Error') || error.message.includes('fetch')) {
        userMessage = "Connection Error: Unable to reach the shipping service.\n\n" +
          "Please try:\n" +
          "• Check your internet connection\n" +
          "• Refresh the page and try again\n" +
          "• If the problem persists, contact support";
      } else if (error.message.includes('Shipping address incomplete') || 
                 error.message.includes('Contact information missing')) {
        userMessage = error.message + "\n\n" +
          "Tip: Make sure all required address fields are filled in completely.";
      } else if (error.message.includes('Invalid postal code') || 
                 error.message.includes('Invalid location')) {
        userMessage = error.message + "\n\n" +
          "Suggestion: Try using the address autocomplete feature to ensure the address format is correct.";
      } else if (error.message.includes('Product shipping error') || 
                 error.message.includes('not available') ||
                 error.message.includes('not available in BigCommerce B2B system')) {
        userMessage = error.message + "\n\n" +
          "Alternative: You can use the 'Custom Shipping' option to manually enter shipping costs.";
      } else if (error.message.includes('service unavailable') || 
                 error.message.includes('temporarily down')) {
        userMessage = error.message + "\n\n" +
          "Alternative: Use 'Custom Shipping' to manually enter shipping costs while the service is restored.";
      } else {
        // Generic error with helpful guidance
        userMessage = "Shipping Calculation Error: " + (error.message || "Unable to calculate shipping rates") + "\n\n" +
          "What you can do:\n" +
          "• Verify all address fields are complete and accurate\n" +
          "• Try refreshing the page\n" +
          "• Use 'Custom Shipping' to manually enter costs\n" +
          "• Contact support if the issue continues";
      }
      
      setShippingRatesError(userMessage);
    } finally {
      setIsLoadingShippingRates(false);
    }
  };

  // Combine B2B shipping rates with custom methods
  const allShippingMethods = [
    ...shippingRates,
    ...(customShippingMethods || [])
  ];
  const isShippingLoading = isLoadingShippingRates || customMethodsLoading;

  // Create quote in BigCommerce
  const createQuoteMutation = useMutation({
    mutationFn: async (quoteData: ExtractedData & { shipping?: ShippingMethod }) => {
      console.log("Creating quote with data:", quoteData);
      
      const response = await fetch("/api/b2b-quotes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(quoteData),
      });
      
      const responseData = await response.json();
      console.log("Quote creation response:", responseData);
      
      if (!response.ok) {
        console.error("Quote creation failed:", responseData);
        throw new Error(responseData.message || responseData.error || "Failed to create quote");
      }
      
      return responseData;
    },
    onSuccess: (data) => {
      console.log("Quote created successfully:", data);
      toast({
        title: editingQuoteId ? "Quote Updated" : "Quote Created",
        description: `Quote ${data.quoteNumber || `#${data.quoteId || data.id}`} has been ${editingQuoteId ? 'updated in' : 'saved to'} BigCommerce`,
      });
      
      // Clear editing mode if we were editing
      if (editingQuoteId) {
        setEditingQuoteId(null);
      }
      
      queryClient.invalidateQueries({ queryKey: ["/api/b2b-quotes"] });
      setActiveTab("quotes");
    },
    onError: (error) => {
      console.error("Quote creation error:", error);
      
      // Enhanced error message parsing for better user feedback
      let errorMessage = "Unknown error occurred";
      let errorDetails = "";
      
      if (error instanceof Error) {
        errorMessage = error.message;
        
        // Parse specific error types for better feedback
        if (errorMessage.includes("PRODUCTS_NOT_FOUND")) {
          errorDetails = "Some products are not available in BigCommerce. Please check product SKUs and try again.";
        } else if (errorMessage.includes("SHIPPING_ADDRESS")) {
          errorDetails = "Invalid shipping address provided. Please verify all address fields are complete.";
        } else if (errorMessage.includes("API Error:")) {
          errorDetails = "BigCommerce API error. Please check your internet connection and try again.";
        } else if (errorMessage.includes("Unauthorized")) {
          errorDetails = "Authentication failed. Please refresh the page and try again.";
        } else if (errorMessage.includes("Network Error")) {
          errorDetails = "Connection issue detected. Please check your internet connection.";
        } else if (errorMessage.includes("timeout")) {
          errorDetails = "Request timed out. The server may be busy, please try again in a moment.";
        } else {
          errorDetails = `Technical details: ${errorMessage}`;
        }
      }
      
      toast({
        title: editingQuoteId ? "Quote Update Failed" : "Quote Creation Failed",
        description: `${errorDetails}\n\nIf this problem persists, please contact support.`,
        variant: "destructive",
      });
    },
  });

  // Update existing quote in BigCommerce
  const updateQuoteMutation = useMutation({
    mutationFn: async ({ quoteId, quoteData }: { quoteId: string, quoteData: ExtractedData & { shipping?: ShippingMethod } }) => {
      console.log("Updating quote with data:", { quoteId, quoteData });
      
      const response = await fetch(`/api/b2b-quotes/${quoteId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(quoteData),
      });
      
      const responseData = await response.json();
      console.log("Quote update response:", responseData);
      
      if (!response.ok) {
        console.error("Quote update failed:", responseData);
        throw new Error(responseData.message || responseData.error || "Failed to update quote");
      }
      
      return responseData;
    },
    onSuccess: (data) => {
      console.log("Quote updated successfully:", data);
      toast({
        title: "Quote Updated",
        description: `Quote ${data.quoteNumber || `#${data.quoteId || data.id}`} has been updated in BigCommerce`,
      });
      
      // Clear editing mode
      setEditingQuoteId(null);
      setTempQuoteId(null);
      
      queryClient.invalidateQueries({ queryKey: ["/api/b2b-quotes"] });
      setActiveTab("quotes");
    },
    onError: (error) => {
      console.error("Quote update error:", error);
      toast({
        title: "Quote Update Failed",
        description: error instanceof Error ? error.message : "Failed to update quote",
        variant: "destructive",
      });
    },
  });

  // Send quote email with enhanced configuration
  const sendEmailMutation = useMutation({
    mutationFn: async ({ quoteId, emailConfig }: { quoteId: string; emailConfig: EmailConfig }) => {
      console.log("Sending quote email with config:", { quoteId, emailConfig });
      // Note: toAddress is not sent to API - BigCommerce automatically uses the quote's contact email
      const response = await fetch(`/api/b2b-quotes/${quoteId}/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ccEmail: emailConfig.ccAddress,
          emailTemplate: emailConfig.template,
          withAttach: emailConfig.attachPdf,
          emailLang: emailConfig.language
        }),
      });
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: "Failed to send email" }));
        throw new Error(errorData.message || "Failed to send email");
      }
      return response.json();
    },
    onSuccess: () => {
      setEmailModalOpen(false);
      setSelectedQuoteForEmail(null);
      toast({
        title: "Quote Sent",
        description: "Quote email has been sent successfully",
      });
    },
    onError: (error) => {
      console.error("Email sending error:", error);
      toast({
        title: "Email Failed",
        description: error instanceof Error ? error.message : "Failed to send email",
        variant: "destructive",
      });
    },
  });

  // Duplicate quote
  const duplicateQuoteMutation = useMutation({
    mutationFn: async (quoteId: string) => {
      const response = await fetch(`/api/b2b-quotes/${quoteId}/duplicate`, {
        method: "POST",
      });
      if (!response.ok) throw new Error("Failed to duplicate quote");
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Quote Duplicated",
        description: "Quote has been duplicated successfully",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/b2b-quotes"] });
    },
    onError: (error) => {
      toast({
        title: "Duplicate Failed",
        description: error instanceof Error ? error.message : "Failed to duplicate quote",
        variant: "destructive",
      });
    },
  });

  // Delete quote
  const deleteQuoteMutation = useMutation({
    mutationFn: async (quoteId: string) => {
      const response = await fetch(`/api/b2b-quotes/${quoteId}`, {
        method: "DELETE",
      });
      if (!response.ok) throw new Error("Failed to delete quote");
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Quote Deleted",
        description: "Quote has been deleted successfully",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/b2b-quotes"] });
    },
    onError: (error) => {
      toast({
        title: "Delete Failed",
        description: error instanceof Error ? error.message : "Failed to delete quote",
        variant: "destructive",
      });
    },
  });

  // Bulk delete quotes
  const bulkDeleteMutation = useMutation({
    mutationFn: async (quoteIds: string[]) => {
      const response = await fetch("/api/b2b-quotes/bulk/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quoteIds }),
      });
      if (!response.ok) throw new Error("Failed to delete quotes");
      return response.json();
    },
    onSuccess: (data) => {
      console.log("Bulk delete result:", data);
      if (data.deleted > 0) {
        const successMsg = data.failed > 0 
          ? `${data.deleted} quotes deleted successfully. ${data.failed} failed to delete.`
          : `${data.deleted} quotes deleted successfully`;
        
        toast({
          title: data.success ? "Quotes Deleted" : "Partial Success",
          description: successMsg,
          variant: data.success ? "default" : "default",
        });
        
        // Show details of failures if any
        if (data.errors && data.errors.length > 0) {
          console.log("Failed deletions:", data.errors);
          const failedIds = data.errors.map((e: any) => e.quoteId).join(", ");
          toast({
            title: "Some Deletions Failed",
            description: `Failed to delete quotes: ${failedIds}. Check console for details.`,
            variant: "destructive",
          });
        }
      } else {
        toast({
          title: "Delete Failed",
          description: "No quotes were deleted. All deletion attempts failed.",
          variant: "destructive",
        });
      }
      
      queryClient.invalidateQueries({ queryKey: ["/api/b2b-quotes"] });
      handleSelectNone();
    },
    onError: (error) => {
      toast({
        title: "Bulk Delete Failed",
        description: error instanceof Error ? error.message : "Failed to delete quotes",
        variant: "destructive",
      });
    },
  });

  // Bulk send emails
  const bulkSendEmailMutation = useMutation({
    mutationFn: async ({ quoteIds, ccEmail }: { quoteIds: string[]; ccEmail?: string }) => {
      const response = await fetch("/api/b2b-quotes/bulk/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quoteIds, ccEmail }),
      });
      if (!response.ok) throw new Error("Failed to send emails");
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Emails Sent",
        description: `Emails sent for ${selectedQuotes.size} quotes`,
      });
      handleSelectNone();
    },
    onError: (error) => {
      toast({
        title: "Bulk Email Failed",
        description: error instanceof Error ? error.message : "Failed to send emails",
        variant: "destructive",
      });
    },
  });

  // Bulk archive quotes (if supported by BigCommerce B2B)
  const bulkArchiveMutation = useMutation({
    mutationFn: async (quoteIds: string[]) => {
      const response = await fetch("/api/b2b-quotes/bulk/archive", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quoteIds }),
      });
      if (!response.ok) throw new Error("Failed to archive quotes");
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Quotes Archived",
        description: `${selectedQuotes.size} quotes have been archived successfully`,
      });
      queryClient.invalidateQueries({ queryKey: ["/api/b2b-quotes"] });
      handleSelectNone();
    },
    onError: (error) => {
      toast({
        title: "Bulk Archive Failed",
        description: error instanceof Error ? error.message : "Failed to archive quotes",
        variant: "destructive",
      });
    },
  });

  // Fetch existing quotes
  const { data: quotes, isLoading: quotesLoading } = useQuery<Quote[]>({
    queryKey: ["/api/b2b-quotes"],
    enabled: isAuthenticated,
  });

  // Compute selection state after quotes are loaded
  const isAllSelected = quotes && quotes.length > 0 && selectedQuotes.size === quotes.length;
  const isSomeSelected = selectedQuotes.size > 0 && selectedQuotes.size < (quotes?.length || 0);


  // Fetch B2B companies (all companies, no search query)
  const { data: allCompanies, isLoading: companiesLoading, error: companiesError } = useQuery<B2BCompany[]>({
    queryKey: ["/api/b2b-companies"],
    queryFn: async () => {
      const response = await fetch("/api/b2b-companies");
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      return response.json();
    },
    enabled: isAuthenticated && (isManualMode || activeTab === "review"),
    retry: 1,
  });
  
  // Fetch company addresses
  const { data: companyAddresses, isLoading: addressesLoading, error: addressesError } = useQuery<B2BAddress[]>({
    queryKey: ["/api/b2b-companies", selectedCompanyId, "addresses"],
    queryFn: async () => {
      if (!selectedCompanyId || selectedCompanyId === "no-company") return [];
      const response = await fetch(`/api/b2b-companies/${selectedCompanyId}/addresses`);
      if (!response.ok) {
        throw new Error("Failed to fetch company addresses");
      }
      return response.json();
    },
    enabled: !!selectedCompanyId && selectedCompanyId !== "no-company"
  });
  
  // Fetch default addresses
  const { data: defaultAddresses } = useQuery({
    queryKey: ["/api/b2b-companies", selectedCompanyId, "default-addresses"],
    queryFn: async () => {
      if (!selectedCompanyId || selectedCompanyId === "no-company") return null;
      const response = await fetch(`/api/b2b-companies/${selectedCompanyId}/default-addresses`);
      if (!response.ok) {
        return { defaultBillingAddress: null, defaultShippingAddress: null };
      }
      return response.json();
    },
    enabled: !!selectedCompanyId && selectedCompanyId !== "no-company"
  });

  // Filter companies based on search term (client-side filtering)
  const companies = allCompanies?.filter(company => {
    if (!companySearchTerm) return true;
    const searchLower = companySearchTerm.toLowerCase();
    return (
      company.name?.toLowerCase().includes(searchLower) ||
      company.email?.toLowerCase().includes(searchLower) ||
      company.phone?.toLowerCase().includes(searchLower)
    );
  }) || [];

  // Auto-match extracted company name/email to B2B company and set selectedCompanyId
  // This enables the billing address dropdown to appear after email extraction
  useEffect(() => {
    // Only auto-match if we have extracted data but no company selected yet
    if (!selectedCompanyId && allCompanies && allCompanies.length > 0 && 
        (extractedData.companyName || extractedData.buyerEmail)) {
      
      const extractedCompanyName = extractedData.companyName?.toLowerCase().trim() || '';
      const extractedEmail = extractedData.buyerEmail?.toLowerCase().trim() || '';
      const emailDomain = extractedEmail.includes('@') ? extractedEmail.split('@')[1] : '';
      
      console.log('🔍 Auto-matching company:', { extractedCompanyName, extractedEmail, emailDomain });
      
      // Try to find a matching company
      let matchedCompany = null;
      
      // 1. First try exact company name match
      if (extractedCompanyName) {
        matchedCompany = allCompanies.find(c => 
          c.name?.toLowerCase().trim() === extractedCompanyName
        );
        if (matchedCompany) {
          console.log('✅ Exact company name match found:', matchedCompany.name);
        }
      }
      
      // 2. If no exact match, try partial company name match — only where the BC company name
      //    contains the full extracted name (not the reverse). Allowing "extractedName.includes(bcName)"
      //    causes false positives: e.g. "first to care" contains "care", matching a completely
      //    different company called "Care" and pulling in their billing contact name.
      if (!matchedCompany && extractedCompanyName && extractedCompanyName.length >= 4) {
        matchedCompany = allCompanies.find(c => {
          const companyNameLower = c.name?.toLowerCase().trim() || '';
          return companyNameLower.includes(extractedCompanyName);
        });
        if (matchedCompany) {
          console.log('✅ Partial company name match found:', matchedCompany.name);
        }
      }
      
      // 3. If still no match, try email domain match
      if (!matchedCompany && emailDomain) {
        matchedCompany = allCompanies.find(c => {
          const companyEmail = c.email?.toLowerCase().trim() || '';
          const companyEmailDomain = companyEmail.includes('@') ? companyEmail.split('@')[1] : '';
          return companyEmailDomain === emailDomain;
        });
        if (matchedCompany) {
          console.log('✅ Email domain match found:', matchedCompany.name);
        }
      }
      
      // Set the matched company ID to enable address dropdown
      if (matchedCompany) {
        console.log('🏢 Auto-selecting B2B company:', matchedCompany.id, matchedCompany.name);
        setSelectedCompanyId(matchedCompany.id);
      } else {
        console.log('⚠️ No matching B2B company found for:', extractedCompanyName || extractedEmail);
      }
    }
  }, [selectedCompanyId, allCompanies, extractedData.companyName, extractedData.buyerEmail]);

  const handleExtractData = () => {
    if (!emailText.trim()) {
      toast({
        title: "No Email Text",
        description: "Please paste an email to extract data from",
        variant: "destructive",
      });
      return;
    }
    extractMutation.mutate(emailText);
  };

  // Validate shipping address against BigCommerce ConsignmentAddress requirements
  const validateShippingAddress = (data: ExtractedData): string[] => {
    const errors: string[] = [];
    const address = data.shippingAddress;
    
    if (!address) {
      errors.push("• Shipping Address: Complete shipping address is required");
      return errors;
    }

    // Check required BigCommerce ConsignmentAddress fields
    if (!address.street) {
      errors.push("• Shipping Address: Street address is required");
    }
    
    if (!address.city) {
      errors.push("• Shipping Address: City is required");
    }
    
    if (!address.state) {
      errors.push("• Shipping Address: State/Province is required");
    }
    
    if (!address.zipCode) {
      errors.push("• Shipping Address: Postal code is required");
    }
    
    if (!address.country) {
      errors.push("• Shipping Address: Country is required");
    }

    // Check for contact information (required for BigCommerce API)
    if (!address.firstName && !data.buyerName?.split(' ')[0]) {
      errors.push("• Contact Info: First name is required for shipping");
    }
    
    if (!address.lastName && !data.buyerName?.split(' ')[1]) {
      errors.push("• Contact Info: Last name is required for shipping");
    }
    
    // Email is handled separately but required for ConsignmentAddress
    if (!data.buyerEmail) {
      // This will be caught by the existing email validation
    }

    return errors;
  };

  const handleCreateQuote = () => {
    // Enhanced validation with detailed error messages
    const missingFields: string[] = [];
    const warnings: string[] = [];

    // Enhanced buyer contact information validation with fallbacks
    if (!extractedData.buyerEmail) {
      // FIX: Removed address email fallback - addresses don't have email field in the interface
      // Original code tried: extractedData.shippingAddress?.email || extractedData.billingAddress?.email
      missingFields.push("• Buyer Email: Required for quote creation and communication");
    }
    
    // Check buyer name with smart fallbacks
    if (!extractedData.buyerName) {
      // Try to derive name from address fields
      const shippingName = extractedData.shippingAddress ? 
        `${extractedData.shippingAddress.firstName || ''} ${extractedData.shippingAddress.lastName || ''}`.trim() : '';
      const billingName = extractedData.billingAddress ?
        `${extractedData.billingAddress.firstName || ''} ${extractedData.billingAddress.lastName || ''}`.trim() : '';
      
      const fallbackName = shippingName || billingName;
      if (fallbackName) {
        console.log("Using fallback name from address:", fallbackName);
        setExtractedData(prev => ({ ...prev, buyerName: fallbackName }));
        warnings.push("• Contact Name: Using name from shipping/billing address");
      } else {
        warnings.push("• Buyer Name: Recommended for better communication (will use email prefix if not provided)");
      }
    }
    
    // Check buyer phone with fallbacks
    if (!extractedData.buyerPhone) {
      const fallbackPhone = extractedData.shippingAddress?.phone || extractedData.billingAddress?.phone;
      if (fallbackPhone) {
        console.log("Using fallback phone from address:", fallbackPhone);
        setExtractedData(prev => ({ ...prev, buyerPhone: fallbackPhone }));
        warnings.push("• Contact Phone: Using phone from shipping/billing address");
      } else {
        warnings.push("• Buyer Phone: Optional but recommended for order communication");
      }
    }

    // Check products
    if (!extractedData.products || extractedData.products.length === 0) {
      missingFields.push("• Products: At least one product must be added to the quote");
    } else {
      // Check product details
      const invalidProducts = extractedData.products.filter(p => !p.sku || !p.price);
      if (invalidProducts.length > 0) {
        missingFields.push(`• Product Issues: ${invalidProducts.length} product(s) missing SKU or price information`);
      }
    }

    // Check shipping method
    const hasShippingMethod = selectedShipping || useCustomShipping || extractedData.customShipping?.name;
    if (!hasShippingMethod) {
      missingFields.push("• Shipping Method: Select from calculated rates or enable custom shipping");
      
      // Provide specific guidance based on current state
      if (shippingRatesError) {
        warnings.push("• Shipping calculation failed - consider using custom shipping method");
      } else if (validateShippingAddress(extractedData).length > 0) {
        warnings.push("• Complete shipping address needed for accurate shipping calculation");
      } else if (isLoadingShippingRates) {
        warnings.push("• Shipping rates are still loading - please wait");
      }
    }

    // Check shipping address - validate all BigCommerce required fields
    const shippingValidation = validateShippingAddress(extractedData);
    if (shippingValidation.length > 0) {
      missingFields.push(...shippingValidation);
    }
    
    // Check billing address (optional but recommended)
    if (!extractedData.billingAddress?.street) {
      warnings.push("• Billing Address: Recommended for complete quote information");
    }

    // Check company selection in manual mode
    if (isManualMode && !selectedCompanyId) {
      missingFields.push("• Company Selection: Choose a B2B company for manual quote creation");
    }

    // Show detailed error message if any required fields are missing
    if (missingFields.length > 0) {
      const errorMessage = [
        "Please complete the following required fields:",
        "",
        ...missingFields,
        ...(warnings.length > 0 ? ["", "Additional recommendations:", ...warnings] : [])
      ].join("\n");

      toast({
        title: `Quote Creation Requirements (${missingFields.length} issues)`,
        description: errorMessage,
        variant: "destructive",
      });
      return;
    }

    // Show warnings if any (but still allow quote creation)
    if (warnings.length > 0) {
      const warningMessage = [
        "Note: Some optional information is missing:",
        "",
        ...warnings,
        "",
        "Quote will still be created successfully."
      ].join("\n");

      toast({
        title: "Quote Creation Notice",
        description: warningMessage,
        variant: "default",
      });
    }

    // Determine shipping method: calculated rate, custom method with cost, or manual entry
    let shippingMethod = null;
    
    if (useCustomShipping && selectedCustomMethod && customShippingCost) {
      // Custom B2B shipping method with user-entered cost
      const customMethod = customShippingMethods.find(m => m.id === selectedCustomMethod);
      if (customMethod) {
        shippingMethod = {
          ...customMethod,
          cost: parseFloat(customShippingCost),
          type: 'b2b_custom'
        };
      }
    } else if (selectedShipping && shippingRates.length > 0) {
      // Calculated shipping rate
      shippingMethod = shippingRates.find((method: ShippingMethod) => method.id === selectedShipping);
    } else if (extractedData.customShipping?.name && extractedData.customShipping?.cost) {
      // Manual custom shipping entry (fallback)
      shippingMethod = {
        id: 'custom',
        name: extractedData.customShipping.name,
        cost: extractedData.customShipping.cost,
        type: 'custom_manual',
        estimatedDays: undefined
      };
    }
    
    console.log(`${editingQuoteId ? 'Updating' : 'Creating'} quote with shipping method:`, shippingMethod);
    
    const selectedCompany = companies?.find(c => c.id === selectedCompanyId);
    const finalCompanyName = extractedData.companyName || (selectedCompany ? selectedCompany.name : undefined);
    
    console.log(`📝 Quote ${editingQuoteId ? 'update' : 'creation'} data:`, {
      quoteId: editingQuoteId,
      companyId: selectedCompanyId !== "no-company" ? selectedCompanyId : undefined,
      companyName: finalCompanyName,
      buyerEmail: extractedData.buyerEmail,
      notes: extractedData.notes || '(none)',
      referenceNumber: extractedData.referenceNumber || '(none)',
      poNumber: extractedData.poNumber || '(none)'
    });
    
    const quoteData = {
      ...extractedData,
      companyId: selectedCompanyId !== "no-company" ? selectedCompanyId : undefined, // Include company ID
      companyName: finalCompanyName, // Ensure company name from selected company is passed
      shipping: shippingMethod || undefined
    };
    
    // Use different mutation based on editing mode
    console.log(`📝 [Quote Save] editingQuoteId=${editingQuoteId || 'none'}, tempQuoteId=${tempQuoteId || 'none'} → ${editingQuoteId ? 'UPDATE (PUT)' : 'CREATE (POST)'}`);
    if (editingQuoteId) {
      updateQuoteMutation.mutate({ quoteId: editingQuoteId, quoteData });
    } else {
      createQuoteMutation.mutate(quoteData);
    }
  };

  const handleUpdateField = (field: string, value: any) => {
    setExtractedData(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const handleUpdateAddressField = (addressType: 'billingAddress' | 'shippingAddress', field: string, value: string) => {
    setExtractedData(prev => ({
      ...prev,
      [addressType]: {
        ...prev[addressType],
        [field]: value
      }
    }));
    
    // Don't auto-fetch shipping rates, wait for user to click button
    // if (addressType === 'shippingAddress') {
    //   fetchB2BShippingRates();
    // }
  };

  // Handle company selection and auto-populate billing address
  const handleCompanyChange = async (companyId: string) => {
    setSelectedCompanyId(companyId);
    setCompanyDropdownOpen(false);
    setSelectedBillingAddressId("");
    setSelectedShippingAddressId("");
    
    const company = companies?.find(c => c.id === companyId);
    if (company && companyId !== "no-company") {
      console.log("Setting company name from selected company:", company.name);
      
      // Fetch detailed company data including billing address
      try {
        console.log(`🏢 Fetching company details for ID: ${companyId}`);
        const response = await fetch(`/api/b2b/companies/${companyId}`);
        if (response.ok) {
          const companyData = await response.json();
          console.log("✅ Company data received:", companyData);
          
          setExtractedData(prev => ({
            ...prev,
            companyName: company.name,
            // DON'T update contact details - preserve extracted values
            // buyerEmail: company.email || prev.buyerEmail,
            // buyerPhone: company.phone || prev.buyerPhone,
            // Use company's billing address if available
            billingAddress: companyData.billingAddress ? {
              firstName: companyData.billingAddress.firstName || "",
              lastName: companyData.billingAddress.lastName || "",
              company: company.name,
              street: companyData.billingAddress.addressLine1 || companyData.billingAddress.street || "",
              street2: companyData.billingAddress.addressLine2 || companyData.billingAddress.street2 || "",
              city: companyData.billingAddress.city || "",
              state: companyData.billingAddress.state || "",
              zipCode: companyData.billingAddress.zipCode || companyData.billingAddress.postalCode || "",
              country: companyData.billingAddress.country || "Australia",
              phone: companyData.billingAddress.phone || ""
            } : {
              ...prev.billingAddress,
              company: company.name,
              country: prev.billingAddress?.country || 'Australia'
            }
            // DO NOT update shipping address - extracted shipping address has highest priority
          }));
          
          if (companyData.billingAddress) {
            console.log("✅ Company billing address auto-populated from BigCommerce B2B");
          }
        } else {
          console.warn("Failed to fetch company details, using basic company info");
          setExtractedData(prev => ({
            ...prev,
            companyName: company.name,
            // DON'T update contact details - preserve extracted values
            // buyerEmail: company.email || prev.buyerEmail,
            // buyerPhone: company.phone || prev.buyerPhone,
            billingAddress: {
              ...prev.billingAddress,
              company: company.name,
              country: prev.billingAddress?.country || 'Australia'
            }
            // DO NOT update shipping address - extracted shipping address has highest priority
          }));
        }
      } catch (error) {
        console.error("Error fetching company details:", error);
        // Fallback to basic company info
        setExtractedData(prev => ({
          ...prev,
          companyName: company.name,
          // DON'T update contact details - preserve extracted values
          // buyerEmail: company.email || prev.buyerEmail,
          // buyerPhone: company.phone || prev.buyerPhone,
          billingAddress: {
            ...prev.billingAddress,
            company: company.name,
            country: prev.billingAddress?.country || 'Australia'
          }
          // DO NOT update shipping address - extracted shipping address has highest priority
        }));
      }
    } else if (companyId === "no-company") {
      setExtractedData(prev => ({
        ...prev,
        companyName: "",
        billingAddress: {
          ...prev.billingAddress,
          country: prev.billingAddress?.country || 'Australia'
        }
        // DO NOT update shipping address - extracted shipping address has highest priority
      }));
    }
  };

  // Handle address selection
  const handleAddressSelect = (addressType: 'billing' | 'shipping', addressId: string) => {
    if (addressId === "") {
      // Clear selection
      if (addressType === 'billing') {
        setSelectedBillingAddressId("");
      } else {
        setSelectedShippingAddressId("");
      }
      return;
    }
    
    const address = companyAddresses?.find(a => a.id === addressId);
    if (!address) return;

    if (addressType === 'billing') {
      setSelectedBillingAddressId(addressId);
      setExtractedData(prev => ({
        ...prev,
        billingAddress: {
          firstName: address.firstName,
          lastName: address.lastName,
          company: address.company,
          street: address.street,
          street2: address.street2,
          city: address.city,
          state: address.state,
          zipCode: address.zipCode,
          country: address.country || 'Australia',
          phone: address.phone
        }
      }));
    } else {
      setSelectedShippingAddressId(addressId);
      setExtractedData(prev => ({
        ...prev,
        shippingAddress: {
          firstName: address.firstName,
          lastName: address.lastName,
          company: address.company,
          street: address.street,
          street2: address.street2,
          city: address.city,
          state: address.state,
          zipCode: address.zipCode,
          country: address.country || 'Australia',
          phone: address.phone
        }
      }));
    }
  };

  // Effect to copy billing to shipping when checkbox is checked
  useEffect(() => {
    if (sameAsBilling && extractedData.billingAddress) {
      setExtractedData(prev => ({
        ...prev,
        shippingAddress: {
          firstName: prev.billingAddress?.firstName || "",
          lastName: prev.billingAddress?.lastName || "",
          company: prev.billingAddress?.company || "",
          street: prev.billingAddress?.street || "",
          street2: prev.billingAddress?.street2 || "",
          city: prev.billingAddress?.city || "",
          state: prev.billingAddress?.state || "",
          zipCode: prev.billingAddress?.zipCode || "",
          country: prev.billingAddress?.country || "Australia",
          phone: prev.billingAddress?.phone || prev.shippingAddress?.phone || ""
        }
      }));
    }
  }, [sameAsBilling, extractedData.billingAddress]);

  // Auto-load default addresses when company is selected and addresses are loaded
  useEffect(() => {
    if (selectedCompanyId && selectedCompanyId !== "no-company" && companyAddresses && companyAddresses.length > 0) {
      // Only auto-select if no address is already selected
      if (!selectedBillingAddressId) {
        // Find default billing address - prioritize isDefaultBilling flag, then fall back to isDefault
        const defaultBillingAddr = companyAddresses.find(addr => 
          addr.isDefaultBilling && (addr.type === 'billing' || addr.type === 'both')
        ) || companyAddresses.find(addr => 
          addr.isDefault && (addr.type === 'billing' || addr.type === 'both')
        );
        if (defaultBillingAddr) {
          console.log(`🏢 Auto-selecting default billing address: ${defaultBillingAddr.street}, ${defaultBillingAddr.city}`);
          handleAddressSelect('billing', defaultBillingAddr.id);
        }
      }
      
      // Only auto-select if no address is already selected AND no extracted shipping address exists
      // CRITICAL: Never overwrite extracted shipping addresses from emails
      const hasExtractedShippingAddress = extractedData.shippingAddress && 
        (extractedData.shippingAddress.street || extractedData.shippingAddress.city);
      
      if (!selectedShippingAddressId && !hasExtractedShippingAddress) {
        // Find default shipping address - prioritize isDefaultShipping flag, then fall back to isDefault
        const defaultShippingAddr = companyAddresses.find(addr => 
          addr.isDefaultShipping && (addr.type === 'shipping' || addr.type === 'both')
        ) || companyAddresses.find(addr => 
          addr.isDefault && (addr.type === 'shipping' || addr.type === 'both')
        );
        if (defaultShippingAddr) {
          console.log(`🏢 Auto-selecting default shipping address: ${defaultShippingAddr.street}, ${defaultShippingAddr.city}`);
          handleAddressSelect('shipping', defaultShippingAddr.id);
        }
      }
    }
  }, [selectedCompanyId, companyAddresses]);

  const handleCopyBillingToShipping = () => {
    if (extractedData.billingAddress) {
      setExtractedData(prev => ({
        ...prev,
        shippingAddress: {
          ...prev.billingAddress,
          firstName: prev.buyerName?.split(' ')[0] || '',
          lastName: prev.buyerName?.split(' ')[1] || '',
          company: prev.companyName || '',
          phone: prev.buyerPhone || ''
        }
      }));
      setSameAsBilling(true);
      fetchB2BShippingRates();
    }
  };

  const handleUpdateProduct = (index: number, field: string, value: any) => {
    setExtractedData(prev => ({
      ...prev,
      products: prev.products?.map((p, i) => 
        i === index ? { ...p, [field]: value } : p
      )
    }));
  };

  const handleRemoveProduct = (index: number) => {
    setExtractedData(prev => ({
      ...prev,
      products: prev.products?.filter((_, i) => i !== index)
    }));
  };
  
  const handleStartManualQuote = () => {
    setIsManualMode(true);
    setExtractedData({
      products: [],
      billingAddress: { country: 'Australia' },
      shippingAddress: { country: 'Australia' }
    });
    setActiveTab("review");
  };

  // Check if B2B API is working
  const b2bApiError = companiesError && isManualMode;

  return (
    <div className="min-h-screen bg-background">
      <MobileHeader title="B2B Quote Management" showBackButton />
      
      <div className="container mx-auto p-4 space-y-6">
        {b2bApiError && (
          <div className="border border-amber-300 bg-amber-50 rounded-md p-4">
            <div className="flex">
              <div className="flex-shrink-0">
                <AlertCircle className="h-5 w-5 text-amber-400" />
              </div>
              <div className="ml-3">
                <h3 className="text-sm font-medium text-amber-800">B2B Edition Not Available</h3>
                <div className="mt-2 text-sm text-amber-700">
                  <p>
                    The B2B Edition API is not responding. This usually means:
                  </p>
                  <ul className="list-disc list-inside mt-1">
                    <li>B2B Edition is not enabled on your BigCommerce store</li>
                    <li>The B2B API token needs to be generated from the B2B Edition control panel</li>
                  </ul>
                  <p className="mt-2">
                    Contact BigCommerce support to enable B2B Edition on your store.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
        
        <div className="flex flex-col md:flex-row md:items-center gap-4">
          <div className="flex-1">
            <h1 className="text-2xl font-bold hidden md:block">B2B Quote Management</h1>
            <p className="text-muted-foreground">
              Extract quote requests from emails and create BigCommerce B2B quotes
            </p>
          </div>
          <div className="flex gap-2">
            <Button 
              onClick={handleNewQuote}
              className="bg-blue-600 hover:bg-blue-700"
            >
              <Plus className="mr-2 h-4 w-4" />
              New Quote
            </Button>
            <Button 
              variant="outline" 
              onClick={() => window.location.href = '/b2b-quote-rules'}
            >
              <Settings className="mr-2 h-4 w-4" />
              Quote Processing Rules
            </Button>
          </div>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="extract">Extract/Create</TabsTrigger>
            <TabsTrigger value="review">Review</TabsTrigger>
            <TabsTrigger value="quotes">Quotes</TabsTrigger>
          </TabsList>

          <TabsContent value="extract" className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Card>
                <CardHeader>
                  <CardTitle>Email Quote Extraction</CardTitle>
                  <CardDescription>
                    Paste an email containing a quote request to extract structured data
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="email-text">Email Content</Label>
                    <Textarea
                      id="email-text"
                      placeholder="Paste the email text here..."
                      value={emailText}
                      onChange={(e) => setEmailText(e.target.value)}
                      className="min-h-[250px] font-mono text-sm"
                    />
                  </div>
                  
                  <Button 
                    onClick={handleExtractData}
                    disabled={extractMutation.isPending || !emailText.trim()}
                    className="w-full"
                  >
                    {extractMutation.isPending ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Extracting...
                      </>
                    ) : (
                      <>
                        <Brain className="mr-2 h-4 w-4" />
                        Extract & Process
                      </>
                    )}
                  </Button>

                  {extractedData.buyerEmail && !isManualMode && (
                    <Alert>
                      <CheckCircle className="h-4 w-4" />
                      <AlertTitle>Data Extracted</AlertTitle>
                      <AlertDescription>
                        Successfully extracted data. Review in the "Review" tab.
                      </AlertDescription>
                    </Alert>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Manual Quote Creation</CardTitle>
                  <CardDescription>
                    Create a new quote by manually entering all required information
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <p className="text-sm text-muted-foreground">
                    Start with a blank quote form and enter all customer, product, and shipping information manually.
                  </p>
                  
                  <Button 
                    onClick={handleStartManualQuote}
                    className="w-full"
                    variant="outline"
                  >
                    <FileText className="mr-2 h-4 w-4" />
                    Create Manual Quote
                  </Button>

                  {isManualMode && (
                    <Alert>
                      <AlertCircle className="h-4 w-4" />
                      <AlertTitle>Manual Mode Active</AlertTitle>
                      <AlertDescription>
                        Fill in all fields in the "Review" tab to create your quote.
                      </AlertDescription>
                    </Alert>
                  )}
                </CardContent>
              </Card>
            </div>
          </TabsContent>



          <TabsContent value="review" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Review Quote Details</CardTitle>
                <CardDescription>
                  Review and edit extracted information before creating the quote
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Extraction Warnings */}
                {showExtractionWarnings && extractionWarnings && (
                  <div className="border border-yellow-300 bg-yellow-50 rounded-lg p-4 space-y-3">
                    <div className="flex items-start justify-between">
                      <div className="flex items-center space-x-2">
                        <div className="w-5 h-5 rounded-full bg-yellow-400 flex items-center justify-center">
                          <span className="text-white text-xs font-bold">!</span>
                        </div>
                        <div>
                          <h4 className="font-semibold text-yellow-800">Extraction Warning</h4>
                          <p className="text-sm text-yellow-700">
                            {extractionWarnings.warningMessage}
                          </p>
                        </div>
                      </div>
                      <Button
                        variant="ghost" 
                        size="sm"
                        onClick={() => setShowExtractionWarnings(false)}
                        className="text-yellow-600 hover:text-yellow-800"
                      >
                        ×
                      </Button>
                    </div>
                    
                    {extractionWarnings.missingProducts && extractionWarnings.missingProducts.length > 0 && (
                      <div className="space-y-3">
                        <h5 className="font-medium text-yellow-800">Missing Products:</h5>
                        <div className="space-y-2">
                          {extractionWarnings.missingProducts.map((missing: any, index: number) => (
                            <div key={index} className="bg-white border border-yellow-200 rounded p-3 space-y-2">
                              <div className="flex justify-between items-start">
                                <div>
                                  <p className="font-medium text-gray-900">
                                    {missing.originalName}
                                    {missing.originalSku && (
                                      <span className="text-sm text-gray-500 ml-2">SKU: {missing.originalSku}</span>
                                    )}
                                  </p>
                                  <p className="text-sm text-gray-600">Quantity: {missing.quantity}</p>
                                  <p className="text-sm text-red-600">{missing.reason}</p>
                                </div>
                              </div>
                              
                              {missing.suggestions && missing.suggestions.length > 0 && (
                                <div className="text-xs text-gray-600">
                                  <p className="font-medium">Suggestions:</p>
                                  <ul className="list-disc list-inside space-y-1 ml-2">
                                    {missing.suggestions.map((suggestion: string, idx: number) => (
                                      <li key={idx}>{suggestion}</li>
                                    ))}
                                  </ul>
                                </div>
                              )}
                              
                              {missing.searchAttempts && missing.searchAttempts.length > 0 && (
                                <details className="text-xs text-gray-500">
                                  <summary className="cursor-pointer font-medium">Search attempts ({missing.searchAttempts.length})</summary>
                                  <div className="mt-1 space-y-1">
                                    {missing.searchAttempts.map((attempt: any, idx: number) => (
                                      <div key={idx}>
                                        • {attempt.method}: "{attempt.query}" → {attempt.results} results
                                      </div>
                                    ))}
                                  </div>
                                </details>
                              )}
                            </div>
                          ))}
                        </div>
                        
                        <div className="flex gap-2 pt-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setActiveTab("products")}
                            className="text-yellow-700 border-yellow-300"
                          >
                            Add Products Manually
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setShowExtractionWarnings(false)}
                            className="text-yellow-700 border-yellow-300"
                          >
                            Continue with Available Products
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
                
                {/* Customer Information */}
                <div className="space-y-4">
                  <h3 className="text-lg font-medium">Customer Information</h3>
                  <div className="grid grid-cols-1 gap-4">
                    {/* Company Field - Top Position */}
                    <div className="space-y-2">
                      <Label htmlFor="company-name">Company</Label>
                      {/* Always show searchable dropdown when there's data to work with - allows user to change company */}
                      {(isManualMode || extractedData.companyName || extractedData.buyerEmail || selectedCompanyId) ? (
                        companiesError ? (
                          <div className="border border-red-300 bg-red-50 rounded-md p-3">
                            <p className="text-sm text-red-800">
                              Unable to load B2B companies. Please ensure B2B Edition is enabled on your BigCommerce store.
                            </p>
                          </div>
                        ) : (
                          <Popover open={companyDropdownOpen} onOpenChange={setCompanyDropdownOpen}>
                            <PopoverTrigger asChild>
                              <Button
                                variant="outline"
                                role="combobox"
                                aria-expanded={companyDropdownOpen}
                                className="w-full justify-between"
                                data-testid="select-company"
                              >
                                {selectedCompanyId === "no-company" 
                                  ? "No Company (Manual Quote)" 
                                  : selectedCompanyId && companies?.find(c => c.id === selectedCompanyId)?.name 
                                    || extractedData.companyName 
                                    || "Search and select a company..."
                                }
                                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                              </Button>
                            </PopoverTrigger>
                            <PopoverContent 
                              className="w-full p-0" 
                              align="start" 
                              side="bottom" 
                              sideOffset={4}
                            >
                              <Command>
                                <CommandInput 
                                  placeholder="Search companies..." 
                                  value={companySearchTerm}
                                  onValueChange={setCompanySearchTerm}
                                />
                                <CommandList>
                                  <CommandEmpty>No companies found.</CommandEmpty>
                                  <CommandGroup>
                                    <CommandItem
                                      value="no-company"
                                      onSelect={() => handleCompanyChange("no-company")}
                                    >
                                      <Package className="mr-2 h-4 w-4" />
                                      No Company (Manual Quote)
                                      <Check
                                        className={`ml-auto h-4 w-4 ${
                                          selectedCompanyId === "no-company" ? "opacity-100" : "opacity-0"
                                        }`}
                                      />
                                    </CommandItem>
                                    {companiesLoading ? (
                                      <CommandItem disabled>
                                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                        Loading companies...
                                      </CommandItem>
                                    ) : companies && companies.length > 0 ? (
                                      companies
                                        .map((company) => (
                                          <CommandItem
                                            key={company.id}
                                            value={company.name}
                                            onSelect={() => handleCompanyChange(company.id)}
                                          >
                                            <Building2 className="mr-2 h-4 w-4" />
                                            <div className="flex flex-col">
                                              <span className="font-medium">{company.name}</span>
                                              {company.email && (
                                                <span className="text-sm text-muted-foreground">{company.email}</span>
                                              )}
                                            </div>
                                            <Check
                                              className={`ml-auto h-4 w-4 ${
                                                selectedCompanyId === company.id ? "opacity-100" : "opacity-0"
                                              }`}
                                            />
                                          </CommandItem>
                                        ))
                                    ) : (
                                      <CommandItem disabled>
                                        No companies found
                                      </CommandItem>
                                    )}
                                  </CommandGroup>
                                </CommandList>
                              </Command>
                            </PopoverContent>
                          </Popover>
                        )
                      ) : (
                        <Input
                          id="company-name"
                          value={extractedData.companyName || ""}
                          onChange={(e) => {
                            handleUpdateField("companyName", e.target.value);
                            // If manually typing company name, clear the selected company ID
                            setSelectedCompanyId("");
                          }}
                        />
                      )}
                    </div>
                    
                    {/* Contact Information - Grid Layout */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="buyer-name">Contact Name</Label>
                        <Input
                          id="buyer-name"
                          value={extractedData.buyerName || ""}
                          onChange={(e) => handleUpdateField("buyerName", e.target.value)}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="buyer-email">Email</Label>
                        <Input
                          id="buyer-email"
                          type="email"
                          value={extractedData.buyerEmail || ""}
                          onChange={(e) => handleUpdateField("buyerEmail", e.target.value)}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="buyer-phone">Phone</Label>
                        <Input
                          id="buyer-phone"
                          type="tel"
                          value={extractedData.buyerPhone || ""}
                          onChange={(e) => handleUpdateField("buyerPhone", e.target.value)}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="po-number">PO Number</Label>
                        <Input
                          id="po-number"
                          value={extractedData.poNumber || ""}
                          onChange={(e) => handleUpdateField("poNumber", e.target.value)}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="reference-number">Reference Number</Label>
                        <Input
                          id="reference-number"
                          value={extractedData.referenceNumber || ""}
                          onChange={(e) => handleUpdateField("referenceNumber", e.target.value)}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <Separator />

                {/* Billing Address */}
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-medium">Billing Address</h3>
                    {/* Show dropdown whenever a company is selected - allows user to change billing address */}
                    {selectedCompanyId && selectedCompanyId !== "no-company" && (
                      <Popover open={billingAddressOpen} onOpenChange={setBillingAddressOpen}>
                        <PopoverTrigger asChild>
                          <Button
                            variant="outline"
                            role="combobox"
                            aria-expanded={billingAddressOpen}
                            className="w-[250px] justify-between"
                            data-testid="select-billing-address"
                          >
                            <span className="flex items-center gap-1 truncate">
                              <MapPin className="h-4 w-4 flex-shrink-0" />
                              <span className="truncate">
                                {selectedBillingAddressId
                                  ? (() => {
                                      const a = companyAddresses?.find(a => a.id === selectedBillingAddressId);
                                      return a ? `${a.street}, ${a.city}` : 'Change Address';
                                    })()
                                  : 'Select Billing Address'}
                              </span>
                            </span>
                            <ChevronsUpDown className="ml-1 h-4 w-4 flex-shrink-0 opacity-50" />
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-[380px] p-0" align="end">
                          <Command>
                            <CommandInput placeholder="Search address…" />
                            <CommandList>
                              {addressesLoading ? (
                                <div className="flex items-center gap-2 px-4 py-3 text-sm text-muted-foreground">
                                  <Loader2 className="h-4 w-4 animate-spin" /> Loading addresses…
                                </div>
                              ) : addressesError ? (
                                <div className="px-4 py-3 text-sm text-destructive">⚠️ {addressesError.message}</div>
                              ) : (
                                <>
                                  <CommandEmpty>No addresses match your search.</CommandEmpty>
                                  <CommandGroup>
                                    {(companyAddresses ?? [])
                                      .filter(a => a.type === 'billing' || a.type === 'both')
                                      .map((address) => {
                                        const label = `${address.firstName} ${address.lastName} - ${address.street}, ${address.city}`;
                                        return (
                                          <CommandItem
                                            key={address.id}
                                            value={label}
                                            onSelect={() => {
                                              handleAddressSelect('billing', address.id);
                                              setBillingAddressOpen(false);
                                            }}
                                            data-testid={`billing-address-${address.id}`}
                                          >
                                            <Check className={`mr-2 h-4 w-4 flex-shrink-0 ${selectedBillingAddressId === address.id ? 'opacity-100' : 'opacity-0'}`} />
                                            <span className="flex-1 min-w-0">
                                              {(address.isDefaultBilling || address.isDefault) && (
                                                <Badge className="mr-2 bg-blue-100 text-blue-800 hover:bg-blue-100 text-xs">Default</Badge>
                                              )}
                                              {label}
                                            </span>
                                          </CommandItem>
                                        );
                                      })}
                                    {(companyAddresses ?? []).filter(a => a.type === 'billing' || a.type === 'both').length === 0 && (
                                      <div className="px-4 py-3 text-sm text-muted-foreground">
                                        No saved billing addresses — enter manually below.
                                      </div>
                                    )}
                                  </CommandGroup>
                                </>
                              )}
                            </CommandList>
                          </Command>
                        </PopoverContent>
                      </Popover>
                    )}
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="billing-first-name">First Name</Label>
                      <Input
                        id="billing-first-name"
                        value={extractedData.billingAddress?.firstName || ""}
                        onChange={(e) => handleUpdateAddressField("billingAddress", "firstName", e.target.value)}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="billing-last-name">Last Name</Label>
                      <Input
                        id="billing-last-name"
                        value={extractedData.billingAddress?.lastName || ""}
                        onChange={(e) => handleUpdateAddressField("billingAddress", "lastName", e.target.value)}
                      />
                    </div>
                    <div className="space-y-2 md:col-span-2">
                      <Label htmlFor="billing-company">Company</Label>
                      <Input
                        id="billing-company"
                        value={extractedData.billingAddress?.company || extractedData.companyName || (selectedCompanyId && selectedCompanyId !== "no-company" ? companies?.find(c => c.id === selectedCompanyId)?.name : "") || ""}
                        onChange={(e) => handleUpdateAddressField("billingAddress", "company", e.target.value)}
                      />
                    </div>
                    <div className="md:col-span-2">
                      <AddressAutocomplete
                        id="billing-street"
                        label="Street Address"
                        value={extractedData.billingAddress?.street || ""}
                        onChange={(value) => handleUpdateAddressField("billingAddress", "street", value)}
                        savedAddresses={companyAddresses?.filter(a => 
                          (a.type === 'billing' || a.type === 'both') && 
                          a.street && a.city && a.state && a.zipCode
                        ).map(a => ({
                          street: a.street!,
                          street2: a.street2,
                          city: a.city!,
                          state: a.state!,
                          zipCode: a.zipCode!,
                          country: a.country || 'Australia'
                        })) || []}
                        onAddressSelect={(suggestion) => {
                          if (suggestion.structured) {
                            // Update all address fields based on the suggestion
                            if (suggestion.structured.street) {
                              handleUpdateAddressField("billingAddress", "street", suggestion.structured.street);
                            }
                            if (suggestion.structured.city || suggestion.structured.suburb) {
                              handleUpdateAddressField("billingAddress", "city", suggestion.structured.city || suggestion.structured.suburb || "");
                            }
                            if (suggestion.structured.state) {
                              handleUpdateAddressField("billingAddress", "state", suggestion.structured.state);
                            }
                            if (suggestion.structured.postcode) {
                              handleUpdateAddressField("billingAddress", "zipCode", suggestion.structured.postcode);
                            }
                            if (suggestion.structured.country) {
                              handleUpdateAddressField("billingAddress", "country", suggestion.structured.country);
                            }
                          }
                        }}
                      />
                    </div>
                    <div className="space-y-2 md:col-span-2">
                      <Label htmlFor="billing-street2">Street Address 2 (Optional)</Label>
                      <Input
                        id="billing-street2"
                        value={extractedData.billingAddress?.street2 || ""}
                        onChange={(e) => handleUpdateAddressField("billingAddress", "street2", e.target.value)}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="billing-city">City</Label>
                      <Input
                        id="billing-city"
                        value={extractedData.billingAddress?.city || ""}
                        onChange={(e) => handleUpdateAddressField("billingAddress", "city", e.target.value)}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="billing-state">State/Province</Label>
                      {extractedData.billingAddress?.country === "Australia" ? (
                        <Select
                          value={extractedData.billingAddress?.state || ""}
                          onValueChange={(value) => handleUpdateAddressField("billingAddress", "state", value)}
                        >
                          <SelectTrigger id="billing-state">
                            <SelectValue placeholder="Select state" />
                          </SelectTrigger>
                          <SelectContent>
                            {AUSTRALIAN_STATES.map((state) => (
                              <SelectItem key={state.value} value={state.label}>
                                {state.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      ) : (
                        <Input
                          id="billing-state"
                          value={extractedData.billingAddress?.state || ""}
                          onChange={(e) => handleUpdateAddressField("billingAddress", "state", e.target.value)}
                        />
                      )}
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="billing-zip">Postal Code</Label>
                      <Input
                        id="billing-zip"
                        value={extractedData.billingAddress?.zipCode || ""}
                        onChange={(e) => handleUpdateAddressField("billingAddress", "zipCode", e.target.value)}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="billing-country">Country</Label>
                      <Input
                        id="billing-country"
                        value={extractedData.billingAddress?.country || "Australia"}
                        onChange={(e) => handleUpdateAddressField("billingAddress", "country", e.target.value)}
                      />
                    </div>
                  </div>
                </div>

                <Separator />

                {/* Shipping Address */}
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-medium">Shipping Address</h3>
                    <div className="flex items-center gap-4">
                      <div className="flex items-center space-x-2">
                        <Checkbox
                          id="same-as-billing"
                          checked={sameAsBilling}
                          onCheckedChange={(checked) => setSameAsBilling(checked as boolean)}
                        />
                        <Label 
                          htmlFor="same-as-billing" 
                          className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
                        >
                          Same as billing address
                        </Label>
                      </div>
                      {(isManualMode || extractedData.buyerEmail) && selectedCompanyId && selectedCompanyId !== "no-company" && !sameAsBilling && (
                        <Popover open={shippingAddressOpen} onOpenChange={setShippingAddressOpen}>
                          <PopoverTrigger asChild>
                            <Button
                              variant="outline"
                              role="combobox"
                              aria-expanded={shippingAddressOpen}
                              className="w-[200px] justify-between"
                            >
                              <span className="flex items-center gap-1 truncate">
                                <MapPin className="h-4 w-4 flex-shrink-0" />
                                <span className="truncate">
                                  {selectedShippingAddressId
                                    ? (() => {
                                        const a = companyAddresses?.find(a => a.id === selectedShippingAddressId);
                                        return a ? `${a.street}, ${a.city}` : 'Saved Addresses';
                                      })()
                                    : 'Saved Addresses'}
                                </span>
                              </span>
                              <ChevronsUpDown className="ml-1 h-4 w-4 flex-shrink-0 opacity-50" />
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-[380px] p-0" align="end">
                            <Command>
                              <CommandInput placeholder="Search address…" />
                              <CommandList>
                                {addressesLoading ? (
                                  <div className="flex items-center gap-2 px-4 py-3 text-sm text-muted-foreground">
                                    <Loader2 className="h-4 w-4 animate-spin" /> Loading addresses…
                                  </div>
                                ) : addressesError ? (
                                  <div className="px-4 py-3 text-sm text-destructive">⚠️ {addressesError.message}</div>
                                ) : (
                                  <>
                                    <CommandEmpty>No addresses match your search.</CommandEmpty>
                                    <CommandGroup>
                                      {(companyAddresses ?? [])
                                        .filter(a => a.type === 'shipping' || a.type === 'both')
                                        .map((address) => {
                                          const label = `${address.firstName} ${address.lastName} - ${address.street}, ${address.city}`;
                                          return (
                                            <CommandItem
                                              key={address.id}
                                              value={label}
                                              onSelect={() => {
                                                handleAddressSelect('shipping', address.id);
                                                setShippingAddressOpen(false);
                                              }}
                                            >
                                              <Check className={`mr-2 h-4 w-4 flex-shrink-0 ${selectedShippingAddressId === address.id ? 'opacity-100' : 'opacity-0'}`} />
                                              <span className="flex-1 min-w-0">
                                                {address.isDefault && (
                                                  <Badge className="mr-2 bg-blue-100 text-blue-800 hover:bg-blue-100 text-xs">Default</Badge>
                                                )}
                                                {label}
                                              </span>
                                            </CommandItem>
                                          );
                                        })}
                                      {(companyAddresses ?? []).filter(a => a.type === 'shipping' || a.type === 'both').length === 0 && (
                                        <div className="px-4 py-3 text-sm text-muted-foreground">
                                          No saved shipping addresses — enter manually below.
                                        </div>
                                      )}
                                    </CommandGroup>
                                  </>
                                )}
                              </CommandList>
                            </Command>
                          </PopoverContent>
                        </Popover>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="shipping-first-name">First Name</Label>
                      <Input
                        id="shipping-first-name"
                        value={extractedData.shippingAddress?.firstName || ""}
                        onChange={(e) => handleUpdateAddressField("shippingAddress", "firstName", e.target.value)}
                        disabled={sameAsBilling}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="shipping-last-name">Last Name</Label>
                      <Input
                        id="shipping-last-name"
                        value={extractedData.shippingAddress?.lastName || ""}
                        onChange={(e) => handleUpdateAddressField("shippingAddress", "lastName", e.target.value)}
                        disabled={sameAsBilling}
                      />
                    </div>
                    <div className="space-y-2 md:col-span-2">
                      <Label htmlFor="shipping-company">Company (Optional)</Label>
                      <Input
                        id="shipping-company"
                        value={extractedData.shippingAddress?.company || ""}
                        onChange={(e) => handleUpdateAddressField("shippingAddress", "company", e.target.value)}
                        disabled={sameAsBilling}
                      />
                    </div>
                    <div className="md:col-span-2">
                      <AddressAutocomplete
                        id="shipping-street"
                        label="Street Address"
                        value={extractedData.shippingAddress?.street || ""}
                        onChange={(value) => handleUpdateAddressField("shippingAddress", "street", value)}
                        disabled={sameAsBilling}
                        savedAddresses={companyAddresses?.filter(a => 
                          (a.type === 'shipping' || a.type === 'both') && 
                          a.street && a.city && a.state && a.zipCode
                        ).map(a => ({
                          street: a.street!,
                          street2: a.street2,
                          city: a.city!,
                          state: a.state!,
                          zipCode: a.zipCode!,
                          country: a.country || 'Australia'
                        })) || []}
                        onAddressSelect={(suggestion) => {
                          if (suggestion.structured) {
                            // Update all address fields based on the suggestion
                            if (suggestion.structured.street) {
                              handleUpdateAddressField("shippingAddress", "street", suggestion.structured.street);
                            }
                            if (suggestion.structured.city || suggestion.structured.suburb) {
                              handleUpdateAddressField("shippingAddress", "city", suggestion.structured.city || suggestion.structured.suburb || "");
                            }
                            if (suggestion.structured.state) {
                              handleUpdateAddressField("shippingAddress", "state", suggestion.structured.state);
                            }
                            if (suggestion.structured.postcode) {
                              handleUpdateAddressField("shippingAddress", "zipCode", suggestion.structured.postcode);
                            }
                            if (suggestion.structured.country) {
                              handleUpdateAddressField("shippingAddress", "country", suggestion.structured.country);
                            }
                          }
                        }}
                      />
                    </div>
                    <div className="space-y-2 md:col-span-2">
                      <Label htmlFor="shipping-street2">Street Address 2 (Optional)</Label>
                      <Input
                        id="shipping-street2"
                        value={extractedData.shippingAddress?.street2 || ""}
                        onChange={(e) => handleUpdateAddressField("shippingAddress", "street2", e.target.value)}
                        disabled={sameAsBilling}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="shipping-city">City</Label>
                      <Input
                        id="shipping-city"
                        value={extractedData.shippingAddress?.city || ""}
                        onChange={(e) => handleUpdateAddressField("shippingAddress", "city", e.target.value)}
                        disabled={sameAsBilling}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="shipping-state">State/Province</Label>
                      {extractedData.shippingAddress?.country === "Australia" ? (
                        <Select
                          value={extractedData.shippingAddress?.state || ""}
                          onValueChange={(value) => handleUpdateAddressField("shippingAddress", "state", value)}
                          disabled={sameAsBilling}
                        >
                          <SelectTrigger id="shipping-state">
                            <SelectValue placeholder="Select state" />
                          </SelectTrigger>
                          <SelectContent>
                            {AUSTRALIAN_STATES.map((state) => (
                              <SelectItem key={state.value} value={state.label}>
                                {state.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      ) : (
                        <Input
                          id="shipping-state"
                          value={extractedData.shippingAddress?.state || ""}
                          onChange={(e) => handleUpdateAddressField("shippingAddress", "state", e.target.value)}
                          placeholder="State/Province"
                          disabled={sameAsBilling}
                        />
                      )}
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="shipping-zip">Postal Code</Label>
                      <Input
                        id="shipping-zip"
                        value={extractedData.shippingAddress?.zipCode || ""}
                        onChange={(e) => handleUpdateAddressField("shippingAddress", "zipCode", e.target.value)}
                        disabled={sameAsBilling}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="shipping-country">Country</Label>
                      <Input
                        id="shipping-country"
                        value={extractedData.shippingAddress?.country || "Australia"}
                        onChange={(e) => handleUpdateAddressField("shippingAddress", "country", e.target.value)}
                        disabled={sameAsBilling}
                      />
                    </div>
                    <div className="space-y-2 md:col-span-2">
                      <Label htmlFor="shipping-phone">Phone</Label>
                      <Input
                        id="shipping-phone"
                        type="tel"
                        value={extractedData.shippingAddress?.phone || ""}
                        onChange={(e) => handleUpdateAddressField("shippingAddress", "phone", e.target.value)}
                        disabled={sameAsBilling}
                      />
                    </div>
                  </div>
                </div>

                <Separator />

                {/* Invalid Products Alert */}
                {showProductErrors && invalidProducts.length > 0 && (
                  <Alert className="border-red-200 bg-red-50">
                    <AlertCircle className="h-4 w-4 text-red-600" />
                    <AlertTitle className="text-red-800">Products Not Found in Store</AlertTitle>
                    <AlertDescription className="text-red-700">
                      <p className="mb-3">The following products could not be found in BigCommerce and need to be fixed:</p>
                      <div className="space-y-2">
                        {invalidProducts.map((product, index) => (
                          <div key={index} className="flex items-center justify-between p-2 bg-white rounded border border-red-200">
                            <div>
                              <p className="font-medium text-sm">{product.name}</p>
                              <p className="text-xs text-muted-foreground">SKU: {product.sku} | ID: {product.productId}</p>
                              <p className="text-xs text-red-600">{product.error}</p>
                            </div>
                            <div className="flex gap-2">
                              <Button 
                                size="sm" 
                                variant="outline"
                                onClick={() => {
                                  // Remove this invalid product from the list
                                  setExtractedData(prev => ({
                                    ...prev,
                                    products: prev.products?.filter(p => p.sku !== product.sku) || []
                                  }));
                                  // Remove from invalid products list
                                  setInvalidProducts(prev => prev.filter((_, i) => i !== index));
                                  if (invalidProducts.length === 1) {
                                    setShowProductErrors(false);
                                  }
                                }}
                              >
                                Remove
                              </Button>
                              <Button 
                                size="sm"
                                onClick={() => {
                                  // Remove from invalid list - user can use product search to replace
                                  setInvalidProducts(prev => prev.filter((_, i) => i !== index));
                                  if (invalidProducts.length === 1) {
                                    setShowProductErrors(false);
                                  }
                                }}
                              >
                                Replace
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                      <Button 
                        className="mt-3" 
                        variant="outline" 
                        size="sm"
                        onClick={() => setShowProductErrors(false)}
                      >
                        Dismiss
                      </Button>
                    </AlertDescription>
                  </Alert>
                )}

                {/* Products */}
                <div className="space-y-4">
                  <h3 className="text-lg font-medium mb-3">Products</h3>
                  <InlineProductSearch 
                    companyId={selectedCompanyId === "no-company" ? undefined : selectedCompanyId}
                    buyerEmail={extractedData.buyerEmail || undefined}
                    onSelectProduct={(product) => {
                      setExtractedData(prev => ({
                        ...prev,
                        products: [...(prev.products || []), {
                          sku: product.sku,
                          name: product.productName,
                          quantity: 1,
                          price: product.calculated_price,
                          b2bProductData: product
                        }]
                      }));
                    }}
                  />
                  
                  {extractedData.products && extractedData.products.length > 0 ? (
                    <div className="space-y-3">
                      {extractedData.products.map((product, index) => (
                        <div key={index} className="p-4 border rounded-lg bg-white shadow-sm">
                          <div className="flex gap-4">
                            <div className="w-20 h-20 flex-shrink-0">
                              {product.b2bProductData?.image_url ? (
                                <img 
                                  src={product.b2bProductData.image_url} 
                                  alt={product.name}
                                  className="w-20 h-20 object-cover rounded"
                                />
                              ) : (
                                <div className="w-20 h-20 bg-gray-100 rounded flex items-center justify-center">
                                  <Package className="w-8 h-8 text-gray-400" />
                                </div>
                              )}
                            </div>
                            <div className="flex-1">
                              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                                {/* Product Info */}
                                <div className="md:col-span-5">
                                  <p className="font-medium text-lg">
                                    {product.name && !/^Variant\s+\S+$/i.test(product.name.trim())
                                      ? product.name
                                      : product.sku}
                                  </p>
                                  <p className="text-sm text-muted-foreground">SKU: {product.sku}</p>
                                  {product.b2bProductData?.option_values && product.b2bProductData.option_values.length > 0 && (
                                    <p className="text-sm text-blue-600 font-medium">
                                      {product.b2bProductData.option_values.map((opt, idx) => {
                                        try {
                                          return `${opt?.option_display_name || 'Option'}: ${opt?.label || 'Unknown'}`;
                                        } catch (e) {
                                          console.error('Error formatting variant option:', e, opt);
                                          return '';
                                        }
                                      }).filter(Boolean).join(', ')}
                                    </p>
                                  )}
                                  {product.b2bProductData?.inventory_level !== undefined && (
                                    <p className="text-xs text-muted-foreground">Stock: {product.b2bProductData.inventory_level}</p>
                                  )}
                                </div>
                                
                                {/* Quantity */}
                                <div className="md:col-span-2">
                                  <Label className="text-sm font-medium">Quantity</Label>
                                  <Input
                                    type="number"
                                    min="1"
                                    value={product.quantity || 1}
                                    onChange={(e) => handleUpdateProduct(index, "quantity", parseInt(e.target.value) || 1)}
                                    className="mt-1"
                                  />
                                </div>
                                
                                {/* Price Controls */}
                                <div className="md:col-span-4">
                                  <Label className="text-sm font-medium">Price per Unit</Label>
                                  <div className="mt-1 space-y-2">
                                    <div className="flex gap-2">
                                      <Input
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        value={product.priceOverride || product.price || 0}
                                        onChange={(e) => {
                                          const newPrice = parseFloat(e.target.value) || 0;
                                          handleUpdateProduct(index, "priceOverride", newPrice);
                                        }}
                                        className="flex-1"
                                      />
                                      <span className="text-sm text-muted-foreground self-center">
                                        or
                                      </span>
                                    </div>
                                    <div className="flex gap-2">
                                      <Input
                                        type="number"
                                        min="0"
                                        max="100"
                                        value={product.discountPercent || ""}
                                        onChange={(e) => {
                                          const discount = parseFloat(e.target.value) || 0;
                                          handleUpdateProduct(index, "discountPercent", discount);
                                          const originalPrice = product.b2bProductData?.calculated_price || product.price || 0;
                                          const discountedPrice = originalPrice * (1 - discount / 100);
                                          handleUpdateProduct(index, "priceOverride", discountedPrice);
                                        }}
                                        placeholder="Discount %"
                                        className="flex-1"
                                      />
                                      <span className="text-sm text-muted-foreground self-center">%</span>
                                    </div>
                                    {product.b2bProductData?.calculated_price && typeof product.b2bProductData.calculated_price === 'number' && (
                                      <p className="text-xs text-muted-foreground">
                                        B2B Price: ${Number(product.b2bProductData.calculated_price).toFixed(2)}
                                      </p>
                                    )}
                                  </div>
                                </div>
                                
                                {/* Remove Button */}
                                <div className="md:col-span-1 flex justify-end">
                                  <Button 
                                    size="icon" 
                                    variant="ghost"
                                    onClick={() => handleRemoveProduct(index)}
                                    className="text-red-500 hover:text-red-700"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                </div>
                              </div>
                              
                              {/* Total Line */}
                              <div className="mt-2 pt-2 border-t">
                                <div className="flex justify-between items-center">
                                  <span className="text-sm text-muted-foreground">
                                    Line Total: {product.quantity || 1} × ${Number(product.priceOverride || product.price || 0).toFixed(2)}
                                  </span>
                                  <span className="font-medium text-lg">
                                    ${((product.quantity || 1) * Number(product.priceOverride || product.price || 0)).toFixed(2)}
                                  </span>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                      
                      {/* Quote Totals */}
                      <div className="p-4 bg-gray-50 rounded-lg">
                        <div className="flex justify-between items-center text-lg font-medium">
                          <span>Subtotal:</span>
                          <span>
                            ${extractedData.products.reduce((total, product) => 
                              total + ((product.quantity || 1) * (product.priceOverride || product.price || 0)), 0
                            ).toFixed(2)}
                          </span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="text-center py-8 border-2 border-dashed border-gray-300 rounded-lg">
                      <Package className="h-12 w-12 text-gray-400 mx-auto mb-2" />
                      <p className="text-gray-500 mb-2">No products added yet</p>
                      <p className="text-sm text-gray-400">Use the "Search Products" button above to add products to this quote</p>
                    </div>
                  )}
                </div>

                <Separator />

                {/* Additional Details */}
                <div className="space-y-4">
                  <h3 className="text-lg font-medium">Additional Details</h3>
                  <div className="space-y-2">
                    <Label htmlFor="notes">Notes</Label>
                    <Textarea
                      id="notes"
                      value={extractedData.notes || ""}
                      onChange={(e) => handleUpdateField("notes", e.target.value)}
                      placeholder="Any special delivery instructions, terms, or notes for this quote..."
                      className="min-h-[100px]"
                    />
                  </div>
                </div>

                {/* Shipping Quotes - Only show when products are added */}
                {extractedData.products && extractedData.products.length > 0 && (
                  <>
                    <Separator />
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <h3 className="text-lg font-medium">Shipping Options</h3>
                        {extractedData.shippingAddress?.street && extractedData.shippingAddress?.city && 
                         extractedData.shippingAddress?.state && extractedData.shippingAddress?.zipCode && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={fetchB2BShippingRates}
                            disabled={isLoadingShippingRates}
                          >
                            {isLoadingShippingRates ? (
                              <>
                                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                Getting Rates...
                              </>
                            ) : (
                              <>
                                <RefreshCw className="h-4 w-4 mr-2" />
                                Get Shipping Rates
                              </>
                            )}
                          </Button>
                        )}
                      </div>
                      
                      {shippingRatesError && (
                        <Alert className="bg-red-50 border-red-200">
                          <AlertCircle className="h-4 w-4 text-red-600" />
                          <AlertTitle className="text-red-800">Shipping Calculation Error</AlertTitle>
                          <AlertDescription className="text-red-700">
                            <div className="space-y-3">
                              {/* Main error message */}
                              <div className="font-medium">
                                {shippingRatesError.split('\n')[0]}
                              </div>
                              
                              {/* Debug details if available */}
                              {shippingRatesError.includes('Endpoint:') && (
                                <details className="text-xs bg-red-100 p-2 rounded border">
                                  <summary className="cursor-pointer font-medium hover:text-red-900">
                                    🔍 Show Technical Details (for debugging)
                                  </summary>
                                  <div className="mt-2 space-y-1 font-mono text-xs">
                                    <pre className="whitespace-pre-wrap">{shippingRatesError}</pre>
                                  </div>
                                </details>
                              )}
                              
                              {/* Simple error without debug info */}
                              {!shippingRatesError.includes('Endpoint:') && (
                                <div className="text-sm mt-2">
                                  <strong>Next steps:</strong>
                                  <ul className="list-disc list-inside mt-1 space-y-1">
                                    <li>Check all address fields are complete</li>
                                    <li>Verify products are added to the quote</li>
                                    <li>Try refreshing the page</li>
                                    <li>Contact support if the issue persists</li>
                                  </ul>
                                </div>
                              )}
                            </div>
                          </AlertDescription>
                        </Alert>
                      )}
                      
                      {!extractedData.shippingAddress?.street || !extractedData.shippingAddress?.city ? (
                        <Alert>
                          <AlertCircle className="h-4 w-4" />
                          <AlertTitle>Complete Shipping Address</AlertTitle>
                          <AlertDescription>
                            Fill in the shipping address above to see available shipping methods and rates.
                          </AlertDescription>
                        </Alert>
                      ) : isShippingLoading || isLoadingShippingRates ? (
                        <div className="flex items-center justify-center p-8">
                          <Loader2 className="h-6 w-6 animate-spin" />
                          <span className="ml-2">Loading shipping options...</span>
                        </div>
                      ) : (
                        <div className="space-y-4">
                          {/* Toggle between calculated rates and custom methods */}
                          <div className="flex items-center space-x-4">
                            <Button
                              type="button"
                              variant={!useCustomShipping ? "default" : "outline"}
                              size="sm"
                              onClick={() => {
                                setUseCustomShipping(false);
                                setSelectedCustomMethod("");
                                setCustomShippingCost("");
                              }}
                            >
                              <Truck className="h-4 w-4 mr-1" />
                              Calculated Rates
                            </Button>
                            <Button
                              type="button"
                              variant={useCustomShipping ? "default" : "outline"}
                              size="sm"
                              onClick={() => {
                                setUseCustomShipping(true);
                                setSelectedShipping("");
                              }}
                            >
                              <Package className="h-4 w-4 mr-1" />
                              Custom Shipping
                            </Button>
                          </div>

                          {!useCustomShipping ? (
                            // Show calculated rates
                            shippingRates.length > 0 ? (
                              <div className="space-y-2">
                                <Label>Select Calculated Rate</Label>
                                <Select value={selectedShipping} onValueChange={setSelectedShipping}>
                                  <SelectTrigger>
                                    <SelectValue placeholder="Select shipping rate" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {shippingRates.map((method: ShippingMethod) => (
                                      <SelectItem key={method.id} value={method.id}>
                                        <div className="flex flex-col w-full">
                                          <div className="flex justify-between items-center w-full">
                                            <span>{method.name}</span>
                                            <span className="ml-4 font-medium">${Number(method.cost || 0).toFixed(2)} AUD</span>
                                          </div>
                                          {method.estimatedDays && (
                                            <span className="text-xs text-gray-500 mt-1">
                                              Estimated delivery: {method.estimatedDays} days
                                            </span>
                                          )}
                                        </div>
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </div>
                            ) : (
                              <Alert className="bg-blue-50 border-blue-200">
                                <AlertCircle className="h-4 w-4 text-blue-600" />
                                <AlertTitle className="text-blue-800">No Shipping Rates Yet</AlertTitle>
                                <AlertDescription className="text-blue-700">
                                  Click the "Get Shipping Rates" button above to fetch available shipping options from BigCommerce B2B API.
                                  If no rates are available, switch to "Custom Shipping" to manually set shipping options.
                                </AlertDescription>
                              </Alert>
                            )
                          ) : (
                            // Show custom shipping methods
                            <div className="space-y-4">
                              {customShippingMethods.length > 0 ? (
                                <>
                                  <div>
                                    <Label htmlFor="custom-method">Select Custom Method</Label>
                                    <Select value={selectedCustomMethod} onValueChange={setSelectedCustomMethod}>
                                      <SelectTrigger className="w-full">
                                        <SelectValue placeholder="Choose custom shipping method" />
                                      </SelectTrigger>
                                      <SelectContent>
                                        {customShippingMethods.map((method) => (
                                          <SelectItem key={method.id} value={method.id}>
                                            <div className="flex flex-col">
                                              <span>{method.name}</span>
                                              {method.description && (
                                                <span className="text-xs text-gray-500">
                                                  {method.description}
                                                </span>
                                              )}
                                            </div>
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                  </div>
                                  {selectedCustomMethod && (
                                    <div>
                                      <Label htmlFor="custom-cost">Shipping Cost (AUD)</Label>
                                      <Input
                                        id="custom-cost"
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        placeholder="Enter shipping cost"
                                        value={customShippingCost}
                                        onChange={(e) => setCustomShippingCost(e.target.value)}
                                      />
                                    </div>
                                  )}
                                </>
                              ) : (
                                <Alert className="bg-orange-50 border-orange-200">
                                  <AlertCircle className="h-4 w-4 text-orange-600" />
                                  <AlertTitle className="text-orange-800">No B2B Custom Methods Available</AlertTitle>
                                  <AlertDescription className="text-orange-700">
                                    B2B custom shipping methods are not configured.
                                  </AlertDescription>
                                </Alert>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </>
                )}

                <div className="flex gap-2">
                  <Button 
                    onClick={handleCreateQuote}
                    disabled={(createQuoteMutation.isPending || updateQuoteMutation.isPending)}
                    title={
                      !extractedData.buyerEmail ? "Buyer email required" :
                      !extractedData.products?.length ? "At least one product required" :
                      (!selectedShipping && !useCustomShipping && !extractedData.customShipping?.name) ? "Shipping method required" :
                      (isManualMode && !selectedCompanyId) ? "Company selection required in manual mode" :
                      "Create quote with current data"
                    }
                  >
                    {(createQuoteMutation.isPending || updateQuoteMutation.isPending) ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        {editingQuoteId ? 'Updating...' : 'Creating...'}
                      </>
                    ) : (
                      <>
                        <Save className="mr-2 h-4 w-4" />
                        {editingQuoteId ? 'Update Quote in BigCommerce' : 'Save Quote to BigCommerce'}
                      </>
                    )}
                  </Button>
                  
                  {editingQuoteId && (
                    <Button 
                      variant="outline"
                      onClick={() => {
                        setEditingQuoteId(null);
                        toast({
                          title: "Edit Mode Cancelled",
                          description: "Returned to new quote creation mode."
                        });
                      }}
                    >
                      <X className="mr-2 h-4 w-4" />
                      Cancel Edit
                    </Button>
                  )}
                  
                  {(createQuoteMutation.data?.id || updateQuoteMutation.data?.quoteId) && (
                    <Button 
                      variant="outline"
                      onClick={() => {
                        const quoteId = createQuoteMutation.data?.id || updateQuoteMutation.data?.quoteId;
                        if (quoteId) {
                          // Use comprehensive email extraction for new quotes
                          // FIX: Removed extractedData.companyEmail - property doesn't exist on ExtractedData
                          const buyerEmail = extractedData.buyerEmail || "";
                          const buyerName = extractedData.buyerName || extractedData.companyName || "";
                          
                          console.log("Setting up email for new quote:", { quoteId, buyerEmail, buyerName, extractedData });
                          
                          setSelectedQuoteForEmail({
                            quoteId: quoteId.toString(),
                            quoteNumber: `Quote ${quoteId}`,
                            buyerEmail,
                            buyerName
                          });
                          setEmailModalOpen(true);
                        }
                      }}
                      disabled={sendEmailMutation.isPending}
                    >
                      <Send className="mr-2 h-4 w-4" />
                      Email Quote to Customer
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="quotes" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Quote History</CardTitle>
                <CardDescription>
                  View and manage existing quotes
                </CardDescription>
              </CardHeader>
              
              {/* Search and Filter Controls */}
              <div className="border-b px-6 py-4">
                <div className="flex flex-col sm:flex-row gap-4">
                  <div className="flex-1">
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
                      <Input
                        placeholder="Search quotes by number, buyer name, company, or email..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="pl-10"
                      />
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Select value={companyFilter} onValueChange={setCompanyFilter}>
                      <SelectTrigger className="w-48">
                        <SelectValue placeholder="Filter by company" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Companies</SelectItem>
                        {/* FIX: Removed quote.company - property doesn't exist on Quote interface */}
                        {quotes && Array.from(new Set(quotes.map(quote => 
                          quote.contactInfo?.company || quote.companyName || quote.companyInfo?.companyName || 'No Company'
                        ).filter(Boolean))).sort().map(company => (
                          <SelectItem key={company} value={company}>
                            {company}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {(searchTerm || companyFilter !== "all") && (
                      <Button 
                        variant="outline" 
                        size="sm"
                        onClick={() => {
                          setSearchTerm("");
                          setCompanyFilter("all");
                        }}
                      >
                        Clear Filters
                      </Button>
                    )}
                  </div>
                </div>
              </div>
              
              {/* Bulk Actions Toolbar */}
              {quotes && quotes.length > 0 && (
                <div className="border-b px-6 py-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <Checkbox
                        checked={isAllSelected}
                        onCheckedChange={(checked) => {
                          if (checked) {
                            handleSelectAll(quotes);
                          } else {
                            handleSelectNone();
                          }
                        }}
                        {...(isSomeSelected && !isAllSelected ? { 'data-indeterminate': true } : {})}
                      />
                      <span className="text-sm font-medium">
                        {selectedQuotes.size === 0 ? 'Select All' : 
                         selectedQuotes.size === quotes.length ? 'All Selected' :
                         `${selectedQuotes.size} of ${quotes.length} Selected`}
                      </span>
                    </div>
                    
                    {showBulkActions && (
                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            const selectedIds = Array.from(selectedQuotes);
                            bulkArchiveMutation.mutate(selectedIds);
                          }}
                          disabled={bulkArchiveMutation.isPending}
                        >
                          {bulkArchiveMutation.isPending ? (
                            <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                          ) : (
                            <Archive className="mr-1 h-3 w-3" />
                          )}
                          Archive ({selectedQuotes.size})
                        </Button>
                        
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            const selectedIds = Array.from(selectedQuotes);
                            bulkSendEmailMutation.mutate({ quoteIds: selectedIds });
                          }}
                          disabled={bulkSendEmailMutation.isPending}
                        >
                          {bulkSendEmailMutation.isPending ? (
                            <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                          ) : (
                            <Mail className="mr-1 h-3 w-3" />
                          )}
                          Send Email ({selectedQuotes.size})
                        </Button>
                        
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            if (window.confirm(`Are you sure you want to delete ${selectedQuotes.size} quotes? This action cannot be undone.`)) {
                              const selectedIds = Array.from(selectedQuotes);
                              bulkDeleteMutation.mutate(selectedIds);
                            }
                          }}
                          disabled={bulkDeleteMutation.isPending}
                          className="text-red-600 hover:text-red-700"
                        >
                          {bulkDeleteMutation.isPending ? (
                            <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                          ) : (
                            <Trash2 className="mr-1 h-3 w-3" />
                          )}
                          Delete ({selectedQuotes.size})
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              )}
              
              <CardContent>
                {quotesLoading ? (
                  <div className="flex items-center justify-center p-8">
                    <Loader2 className="h-6 w-6 animate-spin" />
                  </div>
                ) : quotes && quotes.length > 0 ? (
                  (() => {
                    // Apply search and company filters
                    const filteredQuotes = quotes.filter((quote) => {
                      // Company filter
                      // FIX: Removed quote.company - property doesn't exist on Quote interface
                      if (companyFilter !== "all") {
                        const quoteCompany = quote.contactInfo?.company || quote.companyName || quote.companyInfo?.companyName || 'No Company';
                        if (quoteCompany !== companyFilter) {
                          return false;
                        }
                      }
                      
                      // Search filter
                      if (searchTerm.trim()) {
                        const term = searchTerm.toLowerCase();
                        const searchableFields = [
                          quote.quoteNumber,
                          quote.contactInfo?.name,
                          quote.buyerName,
                          quote.referenceNumber,
                          quote.quoteTitle,
                          quote.contactInfo?.email,
                          quote.buyerEmail,
                          quote.contactInfo?.company,
                          quote.companyName,
                          // FIX: Removed quote.company - property doesn't exist on Quote interface
                          quote.companyInfo?.companyName,
                          quote.poNumber
                        ].filter(Boolean).map(field => field?.toString().toLowerCase());
                        
                        return searchableFields.some(field => field?.includes(term));
                      }
                      
                      return true;
                    });
                    
                    if (filteredQuotes.length === 0) {
                      return (
                        <div className="text-center p-8 text-muted-foreground">
                          <div className="mb-2">No quotes found matching your search</div>
                          {(searchTerm || companyFilter !== "all") && (
                            <Button 
                              variant="outline" 
                              size="sm"
                              onClick={() => {
                                setSearchTerm("");
                                setCompanyFilter("all");
                              }}
                            >
                              Clear Filters
                            </Button>
                          )}
                        </div>
                      );
                    }
                    
                    return (
                      <div className="space-y-4">
                        {(searchTerm || companyFilter !== "all") && (
                          <div className="px-6 text-sm text-muted-foreground">
                            Showing {filteredQuotes.length} of {quotes.length} quotes
                          </div>
                        )}
                        <Accordion type="single" collapsible className="space-y-4">
                          {filteredQuotes.map((quote) => {
                      // Get display values with fallbacks for different field structures
                      const quoteId = quote.quoteId || quote.id || '';
                      const quoteNumber = quote.quoteNumber || `Q${quoteId}`;
                      
                      // Fix buyer name extraction - extract actual person name from quoteTitle
                      let buyerName = 'Unknown Buyer';
                      if (quote.contactInfo?.name) {
                        buyerName = quote.contactInfo.name;
                      } else if (quote.billingAddress?.firstName && quote.billingAddress?.lastName) {
                        buyerName = `${quote.billingAddress.firstName} ${quote.billingAddress.lastName}`;
                      } else if (quote.billingAddress?.firstName) {
                        buyerName = quote.billingAddress.firstName;
                      } else if (quote.quoteTitle) {
                        // Extract person name from quoteTitle (e.g., "Ronald Byrnes - Successful Trial P/O 44924" -> "Ronald Byrnes")
                        const titleParts = quote.quoteTitle.split(' - ');
                        buyerName = titleParts[0] || quote.quoteTitle;
                      } else if (quote.buyerName && quote.buyerName !== quote.quoteTitle && !quote.buyerName.match(/^\d+$/)) {
                        // Only use buyerName if it's not the same as quoteTitle and not just a number (SKU)
                        buyerName = quote.buyerName;
                      } else if (quote.referenceNumber) {
                        buyerName = quote.referenceNumber;
                      }
                      
                      // Use the contact email from correct B2B API field, not the sales rep email
                      const buyerEmail = quote.userEmail || quote.contactInfo?.email || quote.billingAddress?.email || quote.buyerEmail || '';
                      // FIX: Removed quote.company - property doesn't exist on Quote interface
                      const companyName = quote.companyInfo?.companyName || quote.contactInfo?.company || quote.billingAddress?.company || quote.companyName || 'No Company';
                      // Calculate total including shipping for OSCAR display (always show complete total to user)
                      const subtotal = quote.subtotal || 0;
                      const shippingCost = (quote.shippingMethod?.cost || quote.shipping?.cost || 0);
                      const totalAmount = subtotal + shippingCost; // Always show subtotal + shipping to user
                      const createdDate = quote.createdAt || quote.updatedAt || '';
                      const expiresDate = quote.expiredAt || quote.expiresAt || '';
                      const poNumber = quote.poNumber || '';
                      
                      // Get products from either field structure
                      const products = quote.productList || quote.products || [];
                      const shipping = quote.shippingMethod || quote.shipping;
                      
                      return (
                        <AccordionItem key={quoteId} value={quoteId} className="border rounded-lg px-1 group">
                          <div className="flex items-start gap-3 px-4 py-3 relative">
                            <Checkbox
                              checked={selectedQuotes.has(quoteId)}
                              onCheckedChange={(checked) => handleSelectQuote(quoteId, !!checked)}
                              className="mt-1"
                            />
                            <AccordionTrigger className="flex-1 hover:no-underline py-0 pr-0 [&>svg]:hidden">
                              <div className="flex items-center text-left w-full pr-24">
                                <div>
                                  <div className="font-medium text-base">
                                    {quoteNumber} - {buyerName}
                                  </div>
                                <div className="text-sm text-muted-foreground mt-1">
                                  <span className="font-medium text-blue-600">{companyName}</span>
                                  {buyerEmail && <span> • {buyerEmail}</span>}
                                  {poNumber && <span> • PO: {poNumber}</span>}
                                </div>
                                <div className="text-sm text-muted-foreground">
                                  <span className="font-semibold text-green-600">
                                    ${Number(totalAmount).toFixed(2)} AUD
                                  </span>
                                </div>
                                <div className="text-xs text-muted-foreground mt-1">
                                  Created: {createdDate ? new Date(createdDate).toLocaleDateString() : 'Unknown'}
                                  {expiresDate && <span> • Expires: {new Date(expiresDate).toLocaleDateString()}</span>}
                                </div>
                                </div>
                              </div>
                              <div className="absolute right-4 top-1/2 -translate-y-1/2 flex items-center gap-2">
                                <Badge variant={
                                  quote.status === 'accepted' ? 'default' :
                                  quote.status === 'sent' ? 'secondary' :
                                  quote.status === 'declined' ? 'destructive' :
                                  quote.status === 'pending' ? 'outline' :
                                  'outline'
                                }>
                                  {quote.status}
                                </Badge>
                                <ChevronDown className="h-4 w-4 text-gray-400 transition-transform duration-200 rotate-0 [.group[data-state=open]_&]:rotate-180" />
                              </div>
                            </AccordionTrigger>
                          </div>
                          <AccordionContent className="px-4 pb-4">
                            <div className="space-y-4">
                              {/* Products Section */}
                              {products.length > 0 && (
                                <div>
                                  <h4 className="font-medium text-sm mb-2 text-gray-700">Products ({products.length} items)</h4>
                                  <div className="space-y-2">
                                    {/* FIX: Use type casting for union type - products may have productName/name, offeredPrice/price, options */}
                                    {products.map((product, index) => {
                                      const p = product as any; // Safe cast for union type access
                                      const productName = p.productName || p.name || '';
                                      const options = p.options || [];
                                      const unitPrice = p.offeredPrice ?? p.price ?? 0;
                                      return (
                                      <div key={index} className="flex items-center justify-between p-2 bg-gray-50 rounded">
                                        <div className="flex-1">
                                          <div className="font-medium text-sm">
                                            {product.quantity}x {product.sku || 'No SKU'} {productName ? `(${productName})` : ''}
                                            {options.length > 0 && (
                                              <span className="text-muted-foreground ml-1">
                                                ({options.map((opt: any) => `${opt.option_display_name || opt.optionName || 'Option'}: ${opt.label || opt.optionLabel || 'Unknown'}`).join(', ')})
                                              </span>
                                            )}
                                          </div>
                                        </div>
                                        <div className="text-sm font-medium">
                                          ${Number(unitPrice * product.quantity).toFixed(2)}
                                        </div>
                                      </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}
                              
                              {/* Shipping Section */}
                              {/* FIX: Use type casting for union type - shipping may have name/method, type, estimatedDays */}
                              {shipping && (() => {
                                const s = shipping as any; // Safe cast for union type access
                                const shippingName = s.name || s.method || 'Shipping';
                                const shippingType = s.type;
                                const estDays = s.estimatedDays;
                                return (
                                <div>
                                  <h4 className="font-medium text-sm mb-2 text-gray-700">Shipping</h4>
                                  <div className="flex items-center justify-between p-2 bg-blue-50 rounded">
                                    <div className="flex-1">
                                      <div className="font-medium text-sm">
                                        {shippingName}
                                      </div>
                                      <div className="text-xs text-muted-foreground">
                                        {shippingType && <span>Type: {shippingType}</span>}
                                        {estDays && <span> • {estDays} days</span>}
                                      </div>
                                    </div>
                                    <div className="text-sm font-medium">
                                      ${Number(shipping.cost || 0).toFixed(2)}
                                    </div>
                                  </div>
                                </div>
                                );
                              })()}
                              
                              {/* Totals Section */}
                              <div className="border-t pt-3">
                                <div className="space-y-1 text-sm">
                                  <div className="flex justify-between">
                                    <span>Subtotal:</span>
                                    <span>${Number(subtotal).toFixed(2)}</span>
                                  </div>
                                  {shippingCost > 0 && (
                                    <div className="flex justify-between">
                                      <span>Shipping:</span>
                                      <span>${Number(shippingCost).toFixed(2)}</span>
                                    </div>
                                  )}
                                  {quote.taxTotal && Number(quote.taxTotal) > 0 && (
                                    <div className="flex justify-between">
                                      <span>Tax (GST):</span>
                                      <span>${Number(quote.taxTotal).toFixed(2)}</span>
                                    </div>
                                  )}
                                  <div className="flex justify-between font-semibold text-base border-t pt-1">
                                    <span>Total:</span>
                                    <span>${Number(totalAmount).toFixed(2)} AUD</span>
                                  </div>
                                </div>
                              </div>
                              
                              {/* Action Buttons */}
                              <div className="flex gap-2 pt-2">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => {
                                    // Load quote data for editing in our app (works for all quotes)
                                    loadQuoteForEditing(quote);
                                  }}
                                >
                                  <Edit className="mr-1 h-3 w-3" />
                                  Edit Quote
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => duplicateQuoteMutation.mutate(quoteId)}
                                  disabled={duplicateQuoteMutation.isPending}
                                >
                                  {duplicateQuoteMutation.isPending ? (
                                    <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                                  ) : (
                                    <Copy className="mr-1 h-3 w-3" />
                                  )}
                                  Duplicate
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={async () => {
                                    // BigCommerce B2B API doesn't return buyer email in quotes list
                                    // Need to fetch full quote details to get the buyer email
                                    try {
                                      console.log("📧 Fetching full quote details to get buyer email for quote:", quoteId);
                                      
                                      const response = await fetch(`/api/b2b-quotes/${quoteId}`);
                                      if (!response.ok) {
                                        throw new Error(`Failed to fetch quote details: ${response.status}`);
                                      }
                                      
                                      const fullQuote = await response.json();
                                      console.log("📧 Full quote details received:", fullQuote);
                                      
                                      // Extract buyer email from full quote details
                                      const buyerEmail = fullQuote.userEmail || 
                                                       fullQuote.contactInfo?.email || 
                                                       fullQuote.billingAddress?.email || 
                                                       fullQuote.buyerEmail || 
                                                       "";
                                      
                                      const buyerName = fullQuote.contactInfo?.name || 
                                                      `${fullQuote.billingAddress?.firstName || ""} ${fullQuote.billingAddress?.lastName || ""}`.trim() ||
                                                      fullQuote.companyInfo?.companyName || 
                                                      "Unknown Buyer";
                                      
                                      console.log("📧 Email extracted from full quote:", { buyerEmail, buyerName });
                                      
                                      if (!buyerEmail) {
                                        alert("No buyer email found for this quote. Cannot send email.");
                                        return;
                                      }
                                      
                                      setSelectedQuoteForEmail({
                                        quoteId,
                                        quoteNumber: quote.quoteNumber || `Quote ${quoteId}`,
                                        buyerEmail,
                                        buyerName
                                      });
                                      setEmailModalOpen(true);
                                      
                                    } catch (error) {
                                      console.error("Error fetching quote details for email:", error);
                                      alert("Failed to fetch quote details. Cannot send email.");
                                    }
                                  }}
                                  disabled={sendEmailMutation.isPending}
                                >
                                  {sendEmailMutation.isPending ? (
                                    <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                                  ) : (
                                    <Send className="mr-1 h-3 w-3" />
                                  )}
                                  Send Email
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => {
                                    if (window.confirm('Are you sure you want to delete this quote? This action cannot be undone.')) {
                                      deleteQuoteMutation.mutate(quoteId);
                                    }
                                  }}
                                  disabled={deleteQuoteMutation.isPending}
                                  className="text-red-600 hover:text-red-700"
                                >
                                  {deleteQuoteMutation.isPending ? (
                                    <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                                  ) : (
                                    <Trash2 className="mr-1 h-3 w-3" />
                                  )}
                                  Delete
                                </Button>
                              </div>
                              
                              {/* Quote Number - Copy to Clipboard */}
                              <div className="mt-3 pt-3 border-t border-gray-200">
                                <button
                                  onClick={async (event) => {
                                    try {
                                      await navigator.clipboard.writeText(quote.quoteNumber || `${quoteId}`);
                                      // Visual feedback - you could add a toast here if needed
                                      const button = event.target as HTMLButtonElement;
                                      const originalText = button.textContent;
                                      button.textContent = "Copied!";
                                      setTimeout(() => {
                                        button.textContent = originalText;
                                      }, 1000);
                                    } catch (err) {
                                      console.error('Failed to copy:', err);
                                      // Fallback for older browsers
                                      const textArea = document.createElement('textarea');
                                      textArea.value = quote.quoteNumber || `${quoteId}`;
                                      document.body.appendChild(textArea);
                                      textArea.select();
                                      document.execCommand('copy');
                                      document.body.removeChild(textArea);
                                    }
                                  }}
                                  className="text-sm text-gray-600 hover:text-blue-600 hover:underline transition-colors cursor-pointer"
                                  title="Click to copy quote number to clipboard"
                                >
                                  Quote Number: {quote.quoteNumber || `#${quoteId}`}
                                </button>
                              </div>
                            </div>
                          </AccordionContent>
                        </AccordionItem>
                      );
                          })}
                        </Accordion>
                      </div>
                    );
                  })()
                ) : (
                  <div className="text-center p-8 text-muted-foreground">
                    No quotes found
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
      
      {/* Email Confirmation Modal */}
      <EmailConfirmationModal
        isOpen={emailModalOpen}
        onClose={() => {
          setEmailModalOpen(false);
          setSelectedQuoteForEmail(null);
        }}
        onSend={(emailConfig) => {
          if (selectedQuoteForEmail) {
            sendEmailMutation.mutate({
              quoteId: selectedQuoteForEmail.quoteId,
              emailConfig
            });
          }
        }}
        isLoading={sendEmailMutation.isPending}
        quoteInfo={selectedQuoteForEmail || undefined}
      />
    </div>
  );
}