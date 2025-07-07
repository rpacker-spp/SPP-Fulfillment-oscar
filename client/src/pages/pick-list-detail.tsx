import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useRoute, Link } from "wouter";
import { ArrowLeft, Plus, Minus, Search, Package, Trash2, Check, X, ArrowUpDown, Printer, Download, MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import ScannerInput from "@/components/scanner-input";
import CameraScanner from "@/components/camera-scanner";
import MobileHeader from "@/components/mobile-header";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";
import type { PickListWithItems, PickListItemDB, BigCommerceProductDetails } from "@shared/schema";

interface PickListDetailProps {
  params: { id: string };
}

type SortField = "sku" | "productName" | "quantityNeeded" | "isPicked";
type SortDirection = "asc" | "desc";

export default function PickListDetail({ params }: PickListDetailProps) {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [match] = useRoute("/pick-list/:id");
  
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [scannedSku, setScannedSku] = useState("");
  const [manualSku, setManualSku] = useState("");
  const [quantityNeeded, setQuantityNeeded] = useState(1);
  const [sortField, setSortField] = useState<SortField>("sku");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");
  const [isLookingUpProduct, setIsLookingUpProduct] = useState(false);
  const [scannerType, setScannerType] = useState<"keyboard" | "camera">("keyboard");
  const [selectedProduct, setSelectedProduct] = useState<BigCommerceProductDetails | null>(null);
  const [searchingVariants, setSearchingVariants] = useState(false);
  const [lastSearchIdentifier, setLastSearchIdentifier] = useState("");
  const [notes, setNotes] = useState("");

  const manualInputRef = useRef<HTMLInputElement>(null);
  const isMobile = useIsMobile();

  const pickListId = parseInt(params.id);

  // Auto-focus input field when modal opens
  useEffect(() => {
    if (isAddModalOpen && manualInputRef.current) {
      setTimeout(() => {
        manualInputRef.current?.focus();
      }, 100);
    }
  }, [isAddModalOpen]);

  // Fetch pick list with items
  const { data: pickListData, isLoading } = useQuery<PickListWithItems>({
    queryKey: [`/api/pick-lists/${pickListId}`],
    enabled: !!isAuthenticated && !isNaN(pickListId),
  });

  // Lookup product by SKU/barcode
  const lookupProduct = async (identifier: string, searchVariants: boolean = false): Promise<BigCommerceProductDetails | null> => {
    try {
      const url = searchVariants 
        ? `/api/products/lookup/${encodeURIComponent(identifier)}?variants=true`
        : `/api/products/lookup/${encodeURIComponent(identifier)}`;
      const response = await fetch(url);
      if (!response.ok) {
        return null;
      }
      return response.json();
    } catch (error) {
      console.error("Error looking up product:", error);
      return null;
    }
  };

  // Add item to pick list
  const addItemMutation = useMutation({
    mutationFn: async (itemData: {
      sku: string;
      productName: string;
      binPickingNumber?: string;
      quantityNeeded: number;
    }) => {
      const response = await fetch(`/api/pick-lists/${pickListId}/items`, {
        method: "POST",
        body: JSON.stringify(itemData),
        headers: { "Content-Type": "application/json" },
      });
      if (!response.ok) {
        throw new Error("Failed to add item");
      }
      return response.json();
    },
    onSuccess: async () => {
      // Remove the cache completely to force fresh fetch
      queryClient.removeQueries({ queryKey: [`/api/pick-lists/${pickListId}`] });
      queryClient.invalidateQueries({ queryKey: ["/api/pick-lists"] });
      
      // Add a small delay to ensure the cache is cleared
      setTimeout(() => {
        queryClient.refetchQueries({ queryKey: [`/api/pick-lists/${pickListId}`] });
      }, 100);
      
      resetAddModal();
      toast({
        title: "Success",
        description: "Item added to pick list",
      });
      
      // Focus the manual input field for next entry
      setTimeout(() => {
        manualInputRef.current?.focus();
      }, 100);
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to add item",
        variant: "destructive",
      });
    },
  });

  // Update item pick status
  const updateItemMutation = useMutation({
    mutationFn: async ({ itemId, updates }: { itemId: number; updates: Partial<PickListItemDB> }) => {
      const response = await fetch(`/api/pick-lists/items/${itemId}`, {
        method: "PATCH",
        body: JSON.stringify(updates),
        headers: { "Content-Type": "application/json" },
      });
      if (!response.ok) {
        throw new Error("Failed to update item");
      }
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/pick-lists/${pickListId}`] });
      queryClient.invalidateQueries({ queryKey: ["/api/pick-lists"] });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update item",
        variant: "destructive",
      });
    },
  });

  // Delete item from pick list
  const deleteItemMutation = useMutation({
    mutationFn: async (itemId: number) => {
      const response = await fetch(`/api/pick-lists/items/${itemId}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        throw new Error("Failed to delete item");
      }
      return response.ok;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/pick-lists/${pickListId}`] });
      queryClient.invalidateQueries({ queryKey: ["/api/pick-lists"] });
      toast({
        title: "Success",
        description: "Item removed from pick list",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to delete item",
        variant: "destructive",
      });
    },
  });

  // Mark pick list as completed
  const markCompleteeMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch(`/api/pick-lists/${pickListId}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "completed" }),
        headers: { "Content-Type": "application/json" },
      });
      if (!response.ok) {
        throw new Error("Failed to mark pick list as completed");
      }
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/pick-lists", pickListId] });
      toast({
        title: "Success",
        description: "Pick list marked as completed",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to complete pick list",
        variant: "destructive",
      });
    },
  });

  // Send pick list to Slack
  const sendToSlackMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch(`/api/pick-lists/${pickListId}/send-to-slack`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      if (!response.ok) {
        throw new Error("Failed to send pick list to Slack");
      }
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Success",
        description: "Pick list sent to Slack successfully",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to send to Slack",
        variant: "destructive",
      });
    },
  });

  // Update pick list notes
  const updateNotesMutation = useMutation({
    mutationFn: async (newNotes: string) => {
      const response = await fetch(`/api/pick-lists/${pickListId}`, {
        method: "PATCH",
        body: JSON.stringify({ notes: newNotes.trim() || null }),
        headers: { "Content-Type": "application/json" },
      });
      if (!response.ok) {
        throw new Error("Failed to update notes");
      }
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/pick-lists/${pickListId}`] });
      toast({
        title: "Success",
        description: "Notes updated successfully",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update notes",
        variant: "destructive",
      });
    },
  });

  // Initialize notes when pick list data loads
  useEffect(() => {
    if (pickListData && pickListData.notes) {
      setNotes(pickListData.notes);
    }
  }, [pickListData]);

  // Auto-save notes when they change (debounced)
  useEffect(() => {
    if (!pickListData) return;
    
    const timeoutId = setTimeout(() => {
      if (notes !== (pickListData.notes || "")) {
        updateNotesMutation.mutate(notes);
      }
    }, 2000); // 2 second debounce

    return () => clearTimeout(timeoutId);
  }, [notes, pickListData, updateNotesMutation]);

  // Redirect to login if not authenticated
  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      toast({
        title: "Unauthorized",
        description: "You are logged out. Logging in again...",
        variant: "destructive",
      });
      setTimeout(() => {
        window.location.href = "/api/login";
      }, 500);
      return;
    }
  }, [isAuthenticated, authLoading, toast]);

  const handleScanSuccess = async (identifier: string) => {
    setScannedSku(identifier);
    setManualSku(""); // Clear manual input
    setLastSearchIdentifier(identifier);
    setIsLookingUpProduct(true);
    setSearchingVariants(false); // Reset variant search state
    
    // Auto-lookup product details
    const product = await lookupProduct(identifier);
    setIsLookingUpProduct(false);
    
    if (!product) {
      setSelectedProduct(null);
      toast({
        title: "Product Not Found",
        description: `No product found for SKU/barcode: ${identifier}`,
        variant: "destructive",
      });
    } else {
      setSelectedProduct(product);
      toast({
        title: "Product Found",
        description: `${product.name}`,
      });
    }
  };

  const handleSearchVariants = async () => {
    if (!lastSearchIdentifier) return;
    
    setSearchingVariants(true);
    setIsLookingUpProduct(true);
    
    try {
      const product = await lookupProduct(lastSearchIdentifier, true);
      setIsLookingUpProduct(false);
      
      if (!product) {
        toast({
          title: "No Variants Found",
          description: `No product variants found for: ${lastSearchIdentifier}`,
          variant: "destructive",
        });
      } else {
        setSelectedProduct(product);
        setScannedSku(lastSearchIdentifier); // Restore the scanned SKU
        toast({
          title: "Variant Found",
          description: `Found variant: ${product.name}`,
        });
      }
    } catch (error) {
      setIsLookingUpProduct(false);
      toast({
        title: "Search Failed",
        description: "Failed to search product variants",
        variant: "destructive",
      });
    }
  };

  const handleScanError = (error: string) => {
    toast({
      title: "Scan Error",
      description: error,
      variant: "destructive",
    });
  };

  const resetAddModal = () => {
    setScannedSku("");
    setManualSku("");
    setSelectedProduct(null);
    setQuantityNeeded(1);
    setScannerType("keyboard");
    setSearchingVariants(false);
    setLastSearchIdentifier("");
  };

  const handleAddItem = async () => {
    const skuToAdd = scannedSku.trim() || manualSku.trim();
    if (!skuToAdd) {
      toast({
        title: "Error",
        description: "Please scan or enter a SKU",
        variant: "destructive",
      });
      return;
    }

    if (quantityNeeded <= 0) {
      toast({
        title: "Error",
        description: "Quantity must be greater than 0",
        variant: "destructive",
      });
      return;
    }

    // Check if item already exists
    const existingItem = (pickListData?.items || []).find(item => item.sku === skuToAdd);
    if (existingItem) {
      // Update existing item by adding quantities together
      const newQuantityNeeded = existingItem.quantityNeeded + quantityNeeded;
      
      updateItemMutation.mutate({
        itemId: existingItem.id,
        updates: {
          quantityNeeded: newQuantityNeeded,
          // Adjust picked status if needed
          isPicked: (existingItem.quantityPicked || 0) >= newQuantityNeeded ? "true" : "false",
        },
      });
      
      toast({
        title: "Quantity Updated",
        description: `Added ${quantityNeeded} to existing item. New total needed: ${newQuantityNeeded}`,
      });
      
      resetAddModal();
      
      // Focus the manual input field for next entry
      setTimeout(() => {
        manualInputRef.current?.focus();
      }, 100);
      return;
    }

    // Lookup product details for name and bin picking number
    const product = await lookupProduct(skuToAdd);
    
    const itemData = {
      sku: skuToAdd,
      productName: product?.name || `Product ${scannedSku}`,
      binPickingNumber: product?.bin_picking_number || undefined,
      variantOptions: product?.variant_options || null,
      quantityNeeded: quantityNeeded,
    };

    addItemMutation.mutate(itemData);
  };

  const handleToggleItemPicked = (item: PickListItemDB) => {
    const newPickedStatus = item.isPicked === "true" ? "false" : "true";
    // When checkbox is checked, set quantity to full needed amount
    // When unchecked, keep current manual quantity or set to 0 if no manual quantity
    const newQuantityPicked = newPickedStatus === "true" ? item.quantityNeeded : (item.quantityPicked || 0);
    
    updateItemMutation.mutate({
      itemId: item.id,
      updates: {
        isPicked: newPickedStatus,
        quantityPicked: newQuantityPicked,
      },
    });
  };

  const handleDeleteItem = (itemId: number) => {
    if (confirm("Are you sure you want to remove this item from the pick list?")) {
      deleteItemMutation.mutate(itemId);
    }
  };

  const handleQuantityChange = (item: PickListItemDB, newQuantity: number) => {
    // Ensure quantity doesn't exceed needed amount
    const actualQuantity = Math.min(Math.max(0, newQuantity), item.quantityNeeded);
    
    updateItemMutation.mutate({
      itemId: item.id,
      updates: {
        quantityPicked: actualQuantity,
        // Update picked status based on quantity - if quantity equals needed, mark as picked
        isPicked: actualQuantity === item.quantityNeeded ? "true" : "false",
      },
    });
  };

  const handleQuantityNeededChange = (item: PickListItemDB, newQuantityNeeded: number) => {
    // Ensure quantity needed is at least 1
    const actualQuantityNeeded = Math.max(1, newQuantityNeeded);
    
    updateItemMutation.mutate({
      itemId: item.id,
      updates: {
        quantityNeeded: actualQuantityNeeded,
        // Adjust picked quantity if it exceeds the new needed amount
        quantityPicked: Math.min(item.quantityPicked || 0, actualQuantityNeeded),
        // Update picked status based on new quantities
        isPicked: (item.quantityPicked || 0) >= actualQuantityNeeded ? "true" : "false",
      },
    });
  };

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection(sortDirection === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortDirection("asc");
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleExport = () => {
    if (!pickListData) return;
    
    const csvContent = [
      ["SKU", "Product Name", "Bin Picking Number", "Quantity Needed", "Quantity Picked", "Status"],
      ...pickListData.items.map(item => [
        item.sku,
        item.productName,
        item.binPickingNumber || "",
        item.quantityNeeded.toString(),
        item.quantityPicked.toString(),
        item.isPicked === "true" ? "Picked" : "Pending",
      ]),
    ].map(row => row.join(",")).join("\n");

    const blob = new Blob([csvContent], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pick-list-${pickListData.name.replace(/[^a-zA-Z0-9]/g, "-")}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Sort items
  const sortedItems = (pickListData?.items || []).slice().sort((a, b) => {
    let aValue: string | number;
    let bValue: string | number;

    switch (sortField) {
      case "sku":
        aValue = a.sku;
        bValue = b.sku;
        break;
      case "productName":
        aValue = a.productName;
        bValue = b.productName;
        break;
      case "quantityNeeded":
        aValue = a.quantityNeeded;
        bValue = b.quantityNeeded;
        break;
      case "isPicked":
        aValue = a.isPicked === "true" ? 1 : 0;
        bValue = b.isPicked === "true" ? 1 : 0;
        break;
      default:
        aValue = a.sku;
        bValue = b.sku;
    }

    if (typeof aValue === "string" && typeof bValue === "string") {
      return sortDirection === "asc" 
        ? aValue.localeCompare(bValue)
        : bValue.localeCompare(aValue);
    } else {
      return sortDirection === "asc" 
        ? (aValue as number) - (bValue as number)
        : (bValue as number) - (aValue as number);
    }
  }) || [];

  const completedItems = sortedItems.filter(item => item.isPicked === "true").length;
  const totalItems = sortedItems.length;
  const canComplete = totalItems > 0 && completedItems === totalItems;

  if (authLoading || isLoading) {
    return (
      <div className="min-h-screen bg-background">
        <MobileHeader title="Pick List" showBackButton />
        <div className="container mx-auto p-4">
          <div className="text-center py-8">Loading pick list...</div>
        </div>
      </div>
    );
  }

  if (!pickListData) {
    return (
      <div className="min-h-screen bg-background">
        <MobileHeader title="Pick List" showBackButton />
        <div className="container mx-auto p-4">
          <div className="text-center py-8">Pick list not found</div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background print-container">
      <MobileHeader title={pickListData.name} showBackButton />
      
      {/* Print Header - Hidden on screen, visible on print */}
      <div className="print-header hidden">
        <div className="print-title">{pickListData.name}</div>
        <div className="print-date">Created: {new Date(pickListData.createdAt).toLocaleDateString()}</div>
        <div className="print-info">
          Status: {pickListData.status} | Items: {totalItems} | Completed: {completedItems}
        </div>
      </div>
      
      <div className="container mx-auto p-4 space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center gap-4">
          <div className="flex-1">
            <h1 className="text-2xl font-bold hidden md:block">{pickListData.name}</h1>
            <div className="flex items-center gap-4 text-sm text-muted-foreground">
              <span>Created {new Date(pickListData.createdAt).toLocaleDateString()}</span>
              <Badge variant={pickListData.status === "completed" ? "secondary" : "default"}>
                {pickListData.status}
              </Badge>
            </div>
          </div>
          
          <div className="flex flex-wrap gap-2 no-print">
            <Dialog open={isAddModalOpen} onOpenChange={setIsAddModalOpen}>
              <DialogTrigger asChild>
                <Button className="gap-2 flex-1 sm:flex-none">
                  <Plus className="w-4 h-4" />
                  Add Item
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-[95vw] sm:max-w-lg">
                <DialogHeader>
                  <DialogTitle>Add Item to Pick List</DialogTitle>
                  <DialogDescription>
                    Scan or enter a SKU/barcode to add a product to this pick list
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                  {/* Scanner Type Toggle */}
                  <div className="flex justify-center">
                    <div className="flex bg-gray-100 rounded-lg p-1 w-full">
                      <Button
                        type="button"
                        variant={scannerType === "keyboard" ? "default" : "ghost"}
                        size="sm"
                        onClick={() => setScannerType("keyboard")}
                        className="rounded-md flex-1"
                      >
                        <i className="fas fa-keyboard mr-2"></i>Keyboard
                      </Button>
                      <Button
                        type="button"
                        variant={scannerType === "camera" ? "default" : "ghost"}
                        size="sm"
                        onClick={() => setScannerType("camera")}
                        className="rounded-md flex-1"
                      >
                        <i className="fas fa-camera mr-2"></i>Camera
                      </Button>
                    </div>
                  </div>

                  {/* Scanner Input */}
                  {scannerType === "keyboard" ? (
                    <ScannerInput
                      onScanSuccess={handleScanSuccess}
                      placeholder="Scan barcode or enter SKU below"
                      className="w-full"
                      showCameraOption={false}
                    />
                  ) : (
                    <div>
                      <CameraScanner
                        onScanSuccess={handleScanSuccess}
                        onError={handleScanError}
                        className=""
                      />
                    </div>
                  )}

                  {/* Manual Search */}
                  <div>
                    <Label htmlFor="manual-search" className="block text-base font-medium mb-2">
                      SKU or Barcode
                    </Label>
                    <div className="flex space-x-2">
                      <Input
                        ref={manualInputRef}
                        id="manual-search"
                        type="text"
                        value={manualSku}
                        onChange={(e) => {
                          setManualSku(e.target.value);
                          setScannedSku(""); // Clear scanned input when typing manually
                        }}
                        onKeyDown={async (e) => {
                          if (e.key === 'Enter' && manualSku.trim()) {
                            setLastSearchIdentifier(manualSku.trim());
                            setSearchingVariants(false); // Reset variant search state
                            setIsLookingUpProduct(true);
                            const product = await lookupProduct(manualSku.trim());
                            setIsLookingUpProduct(false);
                            if (!product) {
                              setSelectedProduct(null);
                              toast({
                                title: "Product Not Found",
                                description: `No product found for SKU/barcode: ${manualSku}`,
                                variant: "destructive",
                              });
                            } else {
                              setSelectedProduct(product);
                              toast({
                                title: "Product Found",
                                description: `${product.name}`,
                              });
                            }
                          }
                        }}
                        placeholder="Enter SKU or barcode"
                        className="flex-1"
                      />
                      <Button
                        type="button"
                        variant="default"
                        onClick={async () => {
                          if (manualSku.trim()) {
                            setLastSearchIdentifier(manualSku.trim());
                            setSearchingVariants(false); // Reset variant search state
                            setIsLookingUpProduct(true);
                            const product = await lookupProduct(manualSku.trim());
                            setIsLookingUpProduct(false);
                            if (!product) {
                              setSelectedProduct(null);
                              toast({
                                title: "Product Not Found",
                                description: `No product found for SKU/barcode: ${manualSku}`,
                                variant: "destructive",
                              });
                            } else {
                              setSelectedProduct(product);
                              toast({
                                title: "Product Found",
                                description: `${product.name}`,
                              });
                            }
                          } else {
                            toast({
                              title: "Error",
                              description: "Please enter a SKU or barcode to search",
                              variant: "destructive",
                            });
                          }
                        }}
                        disabled={isLookingUpProduct}
                        className="px-3"
                      >
                        <Search className="w-4 h-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setManualSku("");
                          setScannedSku("");
                          setSelectedProduct(null);
                        }}
                        className="px-3"
                      >
                        <X className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>

                  {/* Search Variations Button - Show when no product found but we have a search identifier */}
                  {!selectedProduct && !isLookingUpProduct && lastSearchIdentifier && (
                    <div className="text-center">
                      <Button
                        variant="outline"
                        onClick={handleSearchVariants}
                        disabled={searchingVariants}
                        className="gap-2"
                      >
                        <Search className="w-4 h-4" />
                        {searchingVariants ? "Searching Variations..." : "Search Variations"}
                      </Button>
                      <p className="text-sm text-muted-foreground mt-2">
                        Try searching for product variants with: {lastSearchIdentifier}
                      </p>
                    </div>
                  )}

                  {/* Selected Product Display */}
                  {selectedProduct && (
                    <div className="p-3 bg-muted rounded-lg max-w-full">
                      <div className="flex gap-3">
                        {/* Product Image */}
                        <div className="flex-shrink-0">
                          {selectedProduct.images && selectedProduct.images.length > 0 ? (
                            <img
                              src={selectedProduct.images[0].image_url || selectedProduct.images[0].standard_url || selectedProduct.images[0].image_file}
                              alt={selectedProduct.name}
                              className="w-16 h-16 object-cover rounded border bg-white"
                              onError={(e) => {
                                const img = e.target as HTMLImageElement;
                                img.style.display = 'none';
                              }}
                            />
                          ) : (
                            <div className="w-16 h-16 bg-gray-200 rounded border flex items-center justify-center">
                              <Package className="w-6 h-6 text-gray-400" />
                            </div>
                          )}
                        </div>
                        
                        {/* Product Details */}
                        <div className="flex-1 min-w-0 overflow-hidden">
                          <h3 className="font-semibold text-base mb-1 break-words">{selectedProduct.name}</h3>
                          <div className="space-y-1 text-sm">
                            <div className="break-all"><strong>SKU:</strong> {selectedProduct.sku}</div>
                            {selectedProduct.bin_picking_number && (
                              <div className="break-all"><strong>Bin:</strong> {selectedProduct.bin_picking_number}</div>
                            )}
                            {selectedProduct.variant_options && selectedProduct.variant_options.length > 0 && (
                              <div className="mt-1 flex flex-wrap gap-1">
                                {selectedProduct.variant_options.map((option, index) => (
                                  <span key={index} className="inline-block bg-blue-100 text-blue-800 text-xs px-1.5 py-0.5 rounded break-words">
                                    {option.option_name}: {option.option_value}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                  
                  {/* Quantity Selection - Only show if product is selected */}
                  {selectedProduct && (
                    <div>
                      <Label htmlFor="quantity">Quantity Needed</Label>
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setQuantityNeeded(Math.max(1, quantityNeeded - 1))}
                          disabled={quantityNeeded <= 1}
                          className="w-10 h-10 p-0"
                        >
                          <Minus className="w-4 h-4" />
                        </Button>
                        <Input
                          id="quantity"
                          type="number"
                          min="1"
                          value={quantityNeeded}
                          onChange={(e) => setQuantityNeeded(Math.max(1, parseInt(e.target.value) || 1))}
                          className="text-center w-20"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setQuantityNeeded(quantityNeeded + 1)}
                          className="w-10 h-10 p-0"
                        >
                          <Plus className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                  )}
                  
                  <div className="flex flex-col gap-2 w-full">
                    <div className="flex gap-2">
                      <Button variant="outline" onClick={() => {
                        setIsAddModalOpen(false);
                        resetAddModal();
                      }} className="flex-1">
                        Cancel
                      </Button>
                      <Button 
                        onClick={handleAddItem}
                        disabled={addItemMutation.isPending || !selectedProduct}
                        className="flex-1"
                      >
                        {addItemMutation.isPending ? "Adding..." : "Add Item"}
                      </Button>
                    </div>
                    <Button variant="outline" onClick={() => {
                      setIsAddModalOpen(false);
                      resetAddModal();
                    }} className="w-full">
                      Back to Pick List
                    </Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
            
            <Button variant="outline" onClick={handlePrint} className="gap-2 flex-1 sm:flex-none">
              <Printer className="w-4 h-4" />
              Print
            </Button>
            
            <Button variant="outline" onClick={handleExport} className="gap-2 flex-1 sm:flex-none">
              <Download className="w-4 h-4" />
              Export
            </Button>
            
            <Button 
              variant="outline" 
              onClick={() => sendToSlackMutation.mutate()} 
              disabled={sendToSlackMutation.isPending}
              className="gap-2 flex-1 sm:flex-none"
            >
              <MessageSquare className="w-4 h-4" />
              {sendToSlackMutation.isPending ? "Sending..." : "Send to Slack"}
            </Button>
          </div>
        </div>

        {/* Progress */}
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium">Progress</span>
              <span className="text-sm text-muted-foreground">
                {completedItems} of {totalItems} items picked
              </span>
            </div>
            <div className="w-full bg-muted rounded-full h-2">
              <div 
                className="bg-primary h-2 rounded-full transition-all duration-300"
                style={{ width: totalItems > 0 ? `${(completedItems / totalItems) * 100}%` : "0%" }}
              />
            </div>
            {canComplete && pickListData.status === "active" && (
              <div className="mt-4">
                <Button 
                  onClick={() => markCompleteeMutation.mutate()}
                  disabled={markCompleteeMutation.isPending}
                  className="w-full gap-2"
                >
                  <Check className="w-4 h-4" />
                  {markCompleteeMutation.isPending ? "Completing..." : "Mark as Completed"}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Notes Section */}
        <Card className="no-print">
          <CardHeader>
            <CardTitle className="text-lg font-semibold flex items-center gap-2">
              <MessageSquare className="w-5 h-5" />
              Team Notes
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Add notes for team communication about this pick list..."
                className="w-full h-24 p-3 border-2 border-gray-300 focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-lg resize-none"
                maxLength={500}
              />
              <div className="flex justify-between items-center text-sm text-gray-500">
                <span>{notes.length}/500 characters</span>
                {updateNotesMutation.isPending && (
                  <span className="text-blue-600">Saving...</span>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Items Table */}
        <Card>
          <CardHeader>
            <CardTitle>Items ({totalItems})</CardTitle>
          </CardHeader>
          <CardContent>
            {sortedItems.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                No items in this pick list yet. Add items using the "Add Item" button.
              </div>
            ) : (
              <>
                {/* Desktop Table View */}
                <div className="hidden md:block overflow-x-auto">
                  <Table className="print-table">
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-12 col-pick">Pick</TableHead>
                        <TableHead className="col-sku">
                          <Button
                            variant="ghost"
                            onClick={() => handleSort("sku")}
                            className="h-auto p-0 font-semibold hover:bg-transparent"
                          >
                            SKU
                            <ArrowUpDown className="w-3 h-3 ml-1" />
                          </Button>
                        </TableHead>
                        <TableHead className="col-product">
                          <Button
                            variant="ghost"
                            onClick={() => handleSort("productName")}
                            className="h-auto p-0 font-semibold hover:bg-transparent"
                          >
                            Product Name
                            <ArrowUpDown className="w-3 h-3 ml-1" />
                          </Button>
                        </TableHead>
                        <TableHead className="col-bin">Bin Location</TableHead>
                        <TableHead className="text-center col-qty-needed">
                          <Button
                            variant="ghost"
                            onClick={() => handleSort("quantityNeeded")}
                            className="h-auto p-0 font-semibold hover:bg-transparent"
                          >
                            Qty Needed
                            <ArrowUpDown className="w-3 h-3 ml-1" />
                          </Button>
                        </TableHead>
                        <TableHead className="text-center col-qty-picked">Qty Picked</TableHead>
                        <TableHead className="text-center col-status">
                          <Button
                            variant="ghost"
                            onClick={() => handleSort("isPicked")}
                            className="h-auto p-0 font-semibold hover:bg-transparent"
                          >
                            Status
                            <ArrowUpDown className="w-3 h-3 ml-1" />
                          </Button>
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {sortedItems.map((item) => (
                        <TableRow 
                          key={item.id} 
                          className={cn(
                            "group",
                            item.isPicked === "true" && "bg-muted/50"
                          )}
                        >
                          <TableCell>
                            <Checkbox
                              checked={item.isPicked === "true"}
                              onCheckedChange={() => handleToggleItemPicked(item)}
                              disabled={updateItemMutation.isPending}
                            />
                          </TableCell>
                          <TableCell className="font-medium">{item.sku}</TableCell>
                          <TableCell>
                            <div className={cn(
                              "truncate max-w-[200px]",
                              item.isPicked === "true" && "line-through text-muted-foreground"
                            )}>
                              {item.productName}
                            </div>
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {item.binPickingNumber || "-"}
                          </TableCell>
                          <TableCell className="text-center">
                            <Input
                              type="number"
                              value={item.quantityNeeded}
                              onChange={(e) => handleQuantityNeededChange(item, parseInt(e.target.value) || 0)}
                              className="w-16 text-center"
                              min="1"
                              disabled={updateItemMutation.isPending}
                            />
                          </TableCell>
                          <TableCell className="text-center">
                            <Input
                              type="number"
                              value={item.quantityPicked || 0}
                              onChange={(e) => handleQuantityChange(item, parseInt(e.target.value) || 0)}
                              className="w-16 text-center"
                              min="0"
                              max={item.quantityNeeded}
                              disabled={updateItemMutation.isPending}
                            />
                          </TableCell>
                          <TableCell className="text-center">
                            <Badge 
                              variant={item.isPicked === "true" ? "secondary" : "outline"}
                              className={cn(
                                item.isPicked === "true" 
                                  ? "bg-green-500 text-white hover:bg-green-600 print-status-picked" 
                                  : "bg-orange-500 text-white hover:bg-orange-600 print-status-pending"
                              )}
                            >
                              {item.isPicked === "true" ? "Picked" : "Pending"}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                {/* Mobile Card View */}
                <div className="md:hidden space-y-3">
                  {sortedItems.map((item) => (
                    <Card 
                      key={item.id} 
                      className={cn(
                        "p-4",
                        item.isPicked === "true" && "bg-muted/50"
                      )}
                    >
                      <div className="space-y-3">
                        {/* Header with checkbox and SKU */}
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <Checkbox
                              checked={item.isPicked === "true"}
                              onCheckedChange={() => handleToggleItemPicked(item)}
                              disabled={updateItemMutation.isPending}
                            />
                            <span className="font-medium text-sm">{item.sku}</span>
                          </div>
                          <Badge 
                            variant={item.isPicked === "true" ? "secondary" : "outline"}
                            className={cn(
                              "text-xs",
                              item.isPicked === "true" 
                                ? "bg-green-500 text-white hover:bg-green-600" 
                                : "bg-orange-500 text-white hover:bg-orange-600"
                            )}
                          >
                            {item.isPicked === "true" ? "Picked" : "Pending"}
                          </Badge>
                        </div>

                        {/* Product Name */}
                        <div className={cn(
                          "text-sm font-medium",
                          item.isPicked === "true" && "line-through text-muted-foreground"
                        )}>
                          {item.productName}
                        </div>

                        {/* Variant Options */}
                        {item.variantOptions && Array.isArray(item.variantOptions) && item.variantOptions.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {item.variantOptions.map((option: any, index: number) => (
                              <span key={index} className="inline-block bg-blue-100 text-blue-800 text-xs px-2 py-1 rounded">
                                {option.option_name}: {option.option_value}
                              </span>
                            ))}
                          </div>
                        )}

                        {/* Bin Location */}
                        <div className="text-xs text-muted-foreground">
                          <span className="font-medium">Bin:</span> {item.binPickingNumber || "Not specified"}
                        </div>

                        {/* Quantity Inputs - Each on separate line */}
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-medium">Quantity Needed:</span>
                            <div className="flex items-center gap-2">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => handleQuantityNeededChange(item, Math.max(1, item.quantityNeeded - 1))}
                                disabled={item.quantityNeeded <= 1 || updateItemMutation.isPending}
                                className="w-8 h-8 p-0"
                              >
                                <Minus className="w-3 h-3" />
                              </Button>
                              <Input
                                type="number"
                                value={item.quantityNeeded}
                                onChange={(e) => handleQuantityNeededChange(item, parseInt(e.target.value) || 1)}
                                className="w-16 text-center text-sm"
                                min="1"
                                disabled={updateItemMutation.isPending}
                              />
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => handleQuantityNeededChange(item, item.quantityNeeded + 1)}
                                disabled={updateItemMutation.isPending}
                                className="w-8 h-8 p-0"
                              >
                                <Plus className="w-3 h-3" />
                              </Button>
                            </div>
                          </div>
                          
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-medium">Quantity Picked:</span>
                            <div className="flex items-center gap-2">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => handleQuantityChange(item, Math.max(0, (item.quantityPicked || 0) - 1))}
                                disabled={(item.quantityPicked || 0) <= 0 || updateItemMutation.isPending}
                                className="w-8 h-8 p-0"
                              >
                                <Minus className="w-3 h-3" />
                              </Button>
                              <Input
                                type="number"
                                value={item.quantityPicked || 0}
                                onChange={(e) => handleQuantityChange(item, parseInt(e.target.value) || 0)}
                                className="w-16 text-center text-sm"
                                min="0"
                                max={item.quantityNeeded}
                                disabled={updateItemMutation.isPending}
                              />
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => handleQuantityChange(item, Math.min(item.quantityNeeded, (item.quantityPicked || 0) + 1))}
                                disabled={(item.quantityPicked || 0) >= item.quantityNeeded || updateItemMutation.isPending}
                                className="w-8 h-8 p-0"
                              >
                                <Plus className="w-3 h-3" />
                              </Button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </Card>
                  ))}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}