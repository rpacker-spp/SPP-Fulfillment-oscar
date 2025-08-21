import { useState, useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import type { BigCommerceProductDetails } from "@shared/schema";
import CameraScanner from "@/components/camera-scanner";
import ScannerInput from "@/components/scanner-input";
import MobileHeader from "@/components/mobile-header";
import ImageGalleryModal from "@/components/image-gallery-modal";
import { useIsMobile } from "@/hooks/use-mobile";
import { useTitle } from "@/hooks/useTitle";

export default function ProductLookup() {
  const [searchTerm, setSearchTerm] = useState("");
  const [lookupIdentifier, setLookupIdentifier] = useState("");
  const [scannerType, setScannerType] = useState<"keyboard" | "camera">("keyboard");
  const [searchingVariants, setSearchingVariants] = useState(false);
  const [showImageGallery, setShowImageGallery] = useState(false);
  const { toast } = useToast();
  const isMobile = useIsMobile();
  const searchInputRef = useRef<HTMLInputElement>(null);
  
  useTitle("Product Lookup");

  // Auto-focus the search input when the page loads
  useEffect(() => {
    if (scannerType === "keyboard" && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [scannerType]);

  const { data: product, isLoading, error, refetch } = useQuery<BigCommerceProductDetails & { foundViaVariantBarcode?: boolean; fromCache?: boolean; cacheAge?: number }>({
    queryKey: [`/api/products/lookup/${lookupIdentifier}`, searchingVariants],
    queryFn: async () => {
      console.log(`[Product Lookup] Searching for: ${lookupIdentifier}`);
      const url = searchingVariants 
        ? `/api/products/lookup/${encodeURIComponent(lookupIdentifier)}?variants=true`
        : `/api/products/lookup/${encodeURIComponent(lookupIdentifier)}`;
      const response = await fetch(url, {
        headers: {
          'Content-Type': 'application/json',
        },
      });
      if (!response.ok) {
        // Don't automatically try variants anymore - the backend now handles this comprehensively
        throw new Error(`Product not found for identifier: ${lookupIdentifier}`);
      }
      const result = await response.json();
      
      // Log successful lookup details
      console.log(`[Product Lookup] Found product: ${result.name} (${result.sku})`);
      if (result.foundViaVariantBarcode) {
        console.log(`[Product Lookup] ✓ Found via variation barcode scanning`);
      }
      if (result.fromCache) {
        console.log(`[Product Lookup] ✓ Served from local cache (age: ${result.cacheAge || 'unknown'} minutes)`);
      }
      
      return result;
    },
    enabled: !!lookupIdentifier,
    retry: false
  });

  const handleSearch = () => {
    if (!searchTerm.trim()) {
      toast({
        title: "Search Term Required",
        description: "Please enter a SKU or barcode to search.",
        variant: "destructive"
      });
      return;
    }
    setLookupIdentifier(searchTerm.trim());
    setSearchingVariants(false); // Reset variant search state
    // Clear the search field and refocus for next scan
    setSearchTerm("");
    setTimeout(() => {
      if (searchInputRef.current) {
        searchInputRef.current.focus();
      }
    }, 100);
  };

  const handleScanSuccess = (scannedValue: string) => {
    // Automatically start lookup when scanned
    setLookupIdentifier(scannedValue);
    setSearchingVariants(false); // Reset variant search state
    toast({
      title: "Barcode Scanned",
      description: `Searching for: ${scannedValue} (includes variation barcodes)`,
    });
    // Clear the search field and refocus for next scan
    setSearchTerm("");
    setTimeout(() => {
      if (searchInputRef.current) {
        searchInputRef.current.focus();
      }
    }, 100);
  };

  const handleClearSearch = () => {
    setSearchTerm("");
    setLookupIdentifier("");
    setSearchingVariants(false);
    if (searchInputRef.current) {
      searchInputRef.current.focus();
    }
  };



  const handleScanError = (error: string) => {
    toast({
      title: "Scanner Error",
      description: error,
      variant: "destructive"
    });
  };

  const truncateDescription = (description: string | null | undefined, maxLength: number = 200) => {
    if (!description) return '';
    
    // Strip HTML tags safely using regex instead of DOM manipulation
    // Remove HTML tags while preserving the text content
    const plainText = description
      .replace(/<[^>]*>/g, '') // Remove HTML tags
      .replace(/&nbsp;/g, ' ') // Replace non-breaking spaces
      .replace(/&amp;/g, '&')  // Decode common HTML entities
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .trim();
    
    if (plainText.length <= maxLength) return plainText;
    return plainText.substring(0, maxLength) + "...";
  };

  const formatPrice = (price: number, salePrice?: number) => {
    const formatter = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD'
    });

    if (salePrice && salePrice < price) {
      return (
        <div className="flex items-center space-x-2">
          <span className="text-lg font-bold text-green-600">{formatter.format(salePrice)}</span>
          <span className="text-sm text-gray-500 line-through">{formatter.format(price)}</span>
          <Badge className="bg-red-100 text-red-800">Sale</Badge>
        </div>
      );
    }

    return <span className="text-lg font-bold text-secondary">{formatter.format(price)}</span>;
  };

  if (isMobile) {
    return (
      <div className="min-h-screen bg-background">
        <MobileHeader title="Product Lookup" showBackButton />
        
        <div className="p-4">
          {/* Scanner Type Toggle */}
          <div className="flex justify-center mb-6">
            <div className="flex bg-gray-100 rounded-lg p-1 w-full">
              <Button
                variant={scannerType === "keyboard" ? "default" : "ghost"}
                size="sm"
                onClick={() => setScannerType("keyboard")}
                className="rounded-md flex-1"
              >
                <i className="fas fa-keyboard mr-2"></i>Keyboard
              </Button>
              <Button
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
              className="mb-6"
              showCameraOption={false}
            />
          ) : (
            <div className="mb-6">
              <CameraScanner
                onScanSuccess={handleScanSuccess}
                onError={handleScanError}
                className=""
              />
            </div>
          )}

          {/* Manual Search */}
          <div className="space-y-4">
            <div>
              <Label htmlFor="searchTerm" className="block text-base font-medium text-secondary mb-2">
                SKU or Barcode
              </Label>
              <div className="flex space-x-2">
                <Input
                  ref={searchInputRef}
                  id="searchTerm"
                  type="text"
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setLookupIdentifier("");
                  }}
                  placeholder="Enter SKU or barcode..."
                  className="flex-1"
                  autoFocus
                />
                {searchTerm && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleClearSearch}
                    className="px-3"
                  >
                    <i className="fas fa-times"></i>
                  </Button>
                )}
              </div>
            </div>
            
            <Button 
              onClick={() => setLookupIdentifier(searchTerm)}
              disabled={!searchTerm.trim()}
              className="w-full h-12 text-lg"
            >
              <i className="fas fa-search mr-2"></i>
              Lookup Product
            </Button>
          </div>

          {/* Product Results */}
          {product && (
            <div className="mt-8">
              <Card className="shadow-lg">
                <CardContent className="p-6">
                  {/* Product Images */}
                  {product.images && product.images.length > 0 && (
                    <div className="mb-6">
                      <img
                        src={product.images[0].image_url || product.images[0].standard_url || product.images[0].image_file}
                        alt={product.name}
                        className="w-full h-64 object-cover rounded-lg"
                        onError={(e) => {
                          const target = e.target as HTMLImageElement;
                          target.style.display = 'none';
                        }}
                      />
                    </div>
                  )}

                  {/* Product Details */}
                  <div className="space-y-4">
                    <div>
                      <h3 className="text-xl font-bold text-secondary mb-2">{product.name}</h3>
                      {product.foundViaVariantBarcode && (
                        <div className="mb-2">
                          <Badge variant="secondary" className="bg-blue-100 text-blue-800 border-blue-200">
                            <i className="fas fa-barcode mr-2"></i>Found via product variation barcode
                          </Badge>
                        </div>
                      )}
                      {product.fromCache && (
                        <div className="mb-2">
                          <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">
                            <i className="fas fa-clock mr-2"></i>From local cache ({product.cacheAge || 'unknown'} min old)
                          </Badge>
                        </div>
                      )}
                      <p className="text-gray-600 text-sm mb-4">
                        {product.description ? truncateDescription(product.description) : 'No description available'}
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <p className="text-sm font-medium text-gray-500">SKU</p>
                        <p className="text-lg font-mono">{product.sku}</p>
                      </div>
                      <div>
                        <p className="text-sm font-medium text-gray-500">Price</p>
                        {formatPrice(product.price, product.sale_price)}
                      </div>
                    </div>

                    {(product.inventory_level !== undefined || product.upc || product.gtin || product.bin_picking_number) && (
                      <div className="space-y-2">
                        {product.inventory_level !== undefined && (
                          <div className="flex justify-between">
                            <span className="text-sm font-medium text-gray-500">Stock Level:</span>
                            <Badge variant={product.inventory_level > 0 ? "default" : "destructive"}>
                              {product.inventory_level} units
                            </Badge>
                          </div>
                        )}
                        {product.upc && (
                          <div className="flex justify-between">
                            <span className="text-sm font-medium text-gray-500">UPC:</span>
                            <span className="text-sm font-mono">{product.upc}</span>
                          </div>
                        )}
                        {product.gtin && (
                          <div className="flex justify-between">
                            <span className="text-sm font-medium text-gray-500">GTIN:</span>
                            <span className="text-sm font-mono">{product.gtin}</span>
                          </div>
                        )}
                        {product.bin_picking_number && (
                          <div className="flex justify-between">
                            <span className="text-sm font-medium text-gray-500">Bin Location:</span>
                            <Badge variant="outline">{product.bin_picking_number}</Badge>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="p-6">
      {/* Search Header */}
      <Card className="bg-surface rounded-xl shadow-lg p-6 mb-6">
        <CardContent className="pt-6">
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-2xl font-bold text-secondary">
              <i className="fas fa-search text-primary mr-3"></i>Product Lookup
            </h2>
            <Link href="/">
              <Button variant="outline" size="sm" className="text-secondary border-secondary/20 hover:bg-secondary/5">
                <i className="fas fa-home mr-2"></i>Home
              </Button>
            </Link>
          </div>
          
          {/* Scanner Type Toggle */}
          <div className="flex justify-center mb-6">
            <div className={`flex bg-gray-100 rounded-lg p-1 ${isMobile ? 'w-full' : ''}`}>
              <Button
                variant={scannerType === "keyboard" ? "default" : "ghost"}
                size="sm"
                onClick={() => setScannerType("keyboard")}
                className={`rounded-md ${isMobile ? 'flex-1' : ''}`}
              >
                <i className="fas fa-keyboard mr-2"></i>Keyboard
              </Button>
              <Button
                variant={scannerType === "camera" ? "default" : "ghost"}
                size="sm"
                onClick={() => setScannerType("camera")}
                className={`rounded-md ${isMobile ? 'flex-1' : ''}`}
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
              className="mb-6"
              showCameraOption={false}
            />
          ) : (
            <div className="mb-6">
              <CameraScanner
                onScanSuccess={handleScanSuccess}
                onError={handleScanError}
                className=""
              />
            </div>
          )}

          {/* Manual Search */}
          <div className="space-y-4">
            <div>
              <Label htmlFor="searchTerm" className={`block font-medium text-secondary mb-2 ${isMobile ? 'text-base' : 'text-sm'}`}>
                SKU or Barcode
              </Label>
              <div className="relative">
                <Input
                  ref={searchInputRef}
                  id="searchTerm"
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Enter SKU or barcode manually"
                  className="text-lg pr-10"
                  onKeyPress={(e) => e.key === 'Enter' && handleSearch()}
                  autoFocus
                />
                {searchTerm && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleClearSearch}
                    className="absolute right-2 top-1/2 transform -translate-y-1/2 h-8 w-8 p-0 hover:bg-gray-100"
                  >
                    <i className="fas fa-times text-gray-400"></i>
                  </Button>
                )}
              </div>
            </div>
            
            <Button
              onClick={handleSearch}
              disabled={isLoading}
              className="w-full bg-primary hover:bg-primary-dark text-white font-semibold py-3 px-6 rounded-lg"
            >
              {isLoading ? (
                <>
                  <i className="fas fa-spinner fa-spin mr-2"></i>Searching...
                </>
              ) : (
                <>
                  <i className="fas fa-search mr-2"></i>Lookup Product
                </>
              )}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Error State - Product Not Found */}
      {error && lookupIdentifier && (
        <Card className="bg-red-50 border-2 border-red-200 rounded-xl shadow-lg p-6 mb-6">
          <CardContent className="pt-6 text-center">
            <i className="fas fa-exclamation-triangle text-4xl text-red-500 mb-4"></i>
            <h3 className="text-xl font-bold text-red-700 mb-2">Product Not Found</h3>
            <p className="text-red-600 mb-2">
              No product found for "<span className="font-mono font-semibold">{lookupIdentifier}</span>".
            </p>
            <p className="text-sm text-red-500 mb-4">
              <i className="fas fa-info-circle mr-2"></i>
              Search includes all product variations and barcode types (UPC, GTIN, SKU)
            </p>
            <div className="flex justify-center">
              <Button 
                onClick={() => {
                  setLookupIdentifier("");
                  setSearchTerm("");
                  setSearchingVariants(false);
                  // Refocus the search input
                  setTimeout(() => {
                    if (searchInputRef.current) {
                      searchInputRef.current.focus();
                    }
                  }, 100);
                }}
                variant="outline"
                className="border-red-300 text-red-700 hover:bg-red-100"
              >
                <i className="fas fa-arrow-left mr-2"></i>Try Another Search
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Product Details */}
      {product && (
        <Card className="bg-surface rounded-xl shadow-lg overflow-hidden">
          <div className="md:flex">
            {/* Product Image */}
            <div className="md:w-1/3 p-4">
              {(() => {
                // Safely handle images - could be null, undefined, or not an array
                const imageArray = Array.isArray(product.images) ? product.images : [];
                const validImages = imageArray.filter(img => img && (img.image_url || img.standard_url || img.zoom_url));
                const firstValidImage = validImages[0];
                
                if (firstValidImage) {
                  return (
                    <div className="relative group cursor-pointer" onClick={() => setShowImageGallery(true)}>
                      <img
                        src={firstValidImage.image_url || firstValidImage.standard_url || ''}
                        alt={product.name}
                        className="w-full h-64 md:h-full object-contain bg-gray-50 rounded-lg transition-transform duration-200 group-hover:scale-105"
                        onError={(e) => {
                          (e.target as HTMLImageElement).src = 'https://via.placeholder.com/400x300?text=No+Image';
                        }}
                      />
                      {/* Overlay with zoom icon */}
                      <div className="absolute inset-0 bg-black bg-opacity-0 group-hover:bg-opacity-20 transition-all duration-200 rounded-lg flex items-center justify-center">
                        <div className="opacity-0 group-hover:opacity-100 transition-opacity duration-200 bg-white rounded-full p-3 shadow-lg">
                          <i className="fas fa-search-plus text-xl text-gray-700"></i>
                        </div>
                      </div>
                      {/* Multiple images indicator */}
                      {validImages.length > 1 && (
                        <div className="absolute top-2 right-2 bg-black bg-opacity-70 text-white px-2 py-1 rounded-full text-xs">
                          <i className="fas fa-images mr-1"></i>
                          {validImages.length}
                        </div>
                      )}
                    </div>
                  );
                } else {
                  return (
                    <div className="w-full h-64 md:h-full bg-gray-100 flex items-center justify-center rounded-lg">
                      <div className="text-center text-gray-400">
                        <i className="fas fa-image text-4xl mb-2"></i>
                        <p>No image available</p>
                      </div>
                    </div>
                  );
                }
              })()}
            </div>

            {/* Product Information */}
            <div className="md:w-2/3 p-6">
              <div className="space-y-4">
                {/* Title and SKU */}
                <div>
                  <h3 className="text-2xl font-bold text-secondary mb-2">{product.name}</h3>
                  
                  {/* Variant Options - Prominent Display */}
                  {product.variant_options && product.variant_options.length > 0 && (
                    <div className="mb-4 p-3 bg-blue-50 border-l-4 border-blue-400 rounded-r-lg">
                      <div className="flex items-center mb-2">
                        <i className="fas fa-tag text-blue-600 mr-2"></i>
                        <span className="font-semibold text-blue-800">Product Variant</span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {product.variant_options.map((option, index) => (
                          <Badge key={index} className="bg-blue-100 text-blue-800 border border-blue-300 px-3 py-1 text-sm font-medium">
                            <span className="font-semibold">{option.option_name}:</span> {option.option_value}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}
                  
                  <div className="flex flex-wrap gap-2 mb-2">
                    <Badge variant="outline">SKU: {product.sku}</Badge>
                    {product.upc && <Badge variant="outline">UPC: {product.upc}</Badge>}
                    {product.gtin && <Badge variant="outline">GTIN: {product.gtin}</Badge>}
                  </div>
                </div>

                {/* 2-Column Grid for compact info */}
                <div className="grid grid-cols-2 gap-4">
                  {/* Price */}
                  <div>
                    <Label className="text-sm font-medium text-gray-600">Price</Label>
                    <div className="mt-1">
                      {formatPrice(product.price, product.sale_price)}
                    </div>
                  </div>

                  {/* Inventory Level */}
                  {typeof product.inventory_level === 'number' && (
                    <div>
                      <Label className="text-sm font-medium text-gray-600">Stock Level</Label>
                      <div className="mt-1">
                        <Badge className={`${
                          product.inventory_level > 10 
                            ? 'bg-green-100 text-green-800' 
                            : product.inventory_level > 0 
                              ? 'bg-yellow-100 text-yellow-800'
                              : 'bg-red-100 text-red-800'
                        }`}>
                          {product.inventory_level} units
                        </Badge>
                      </div>
                    </div>
                  )}

                  {/* Bin Picking Number */}
                  {product.bin_picking_number && (
                    <div className="col-span-2">
                      <Label className="text-sm font-medium text-gray-600">Bin Location</Label>
                      <div className="mt-1">
                        <Badge className="bg-blue-100 text-blue-800 text-lg px-3 py-1">
                          <i className="fas fa-map-marker-alt mr-2"></i>
                          {product.bin_picking_number}
                        </Badge>
                      </div>
                    </div>
                  )}
                </div>

                {/* Description - Full Width */}
                {product.description && (
                  <div>
                    <Label className="text-sm font-medium text-gray-600">Description</Label>
                    <div className="mt-1">
                      <p className="text-gray-700 leading-relaxed">
                        {truncateDescription(product.description)}
                        {product.description.length > 200 && product.custom_url && (
                          <a 
                            href={`https://superpharmacyplus.com.au${product.custom_url.url}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-primary hover:text-primary-dark ml-2 font-medium"
                          >
                            Read more →
                          </a>
                        )}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* Empty State */}
      {!product && !error && !isLoading && lookupIdentifier === "" && (
        <Card className="bg-surface rounded-xl shadow-lg p-6">
          <CardContent className="pt-6 text-center">
            <i className="fas fa-barcode text-4xl text-gray-400 mb-4"></i>
            <h3 className="text-lg font-semibold text-secondary mb-2">Ready to Scan</h3>
            <p className="text-gray-600">
              Scan a barcode or enter a SKU to lookup product information
            </p>
          </CardContent>
        </Card>
      )}

      {/* Image Gallery Modal */}
      {product && (
        <ImageGalleryModal
          isOpen={showImageGallery}
          onClose={() => setShowImageGallery(false)}
          images={product.images}
          productName={product.name}
          initialImageIndex={0}
        />
      )}
    </div>
  );
}