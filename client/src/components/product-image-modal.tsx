import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useQuery } from "@tanstack/react-query";
import type { BigCommerceProductDetails } from "@shared/schema";
import ImageGalleryModal from "./image-gallery-modal";

interface ProductImageModalProps {
  isOpen: boolean;
  onClose: () => void;
  sku: string;
  productName: string;
}

export default function ProductImageModal({ isOpen, onClose, sku, productName }: ProductImageModalProps) {
  const [showImageGallery, setShowImageGallery] = useState(false);
  
  const { data: product, isLoading, error } = useQuery<BigCommerceProductDetails>({
    queryKey: [`/api/products/lookup/${sku}`],
    queryFn: async () => {
      const response = await fetch(`/api/products/lookup/${encodeURIComponent(sku)}`, {
        headers: {
          'Content-Type': 'application/json',
        },
      });
      if (!response.ok) {
        throw new Error(`Product not found for SKU: ${sku}`);
      }
      return response.json();
    },
    enabled: isOpen && !!sku,
    retry: false
  });

  const truncateDescription = (description: string, maxLength: number = 200) => {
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

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold">Product Details</DialogTitle>
          <DialogDescription>
            View detailed product information including images, pricing, and specifications for {productName}
          </DialogDescription>
        </DialogHeader>
        
        {isLoading && (
          <div className="flex items-center justify-center py-8">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
            <span className="ml-2">Loading product details...</span>
          </div>
        )}

        {error && (
          <Card className="border-red-200 bg-red-50">
            <CardContent className="p-6 text-center">
              <h3 className="text-xl font-bold text-red-700 mb-2">Product Not Found</h3>
              <p className="text-red-600 mb-4">
                Unable to load details for "<span className="font-mono font-semibold">{sku}</span>".
              </p>
            </CardContent>
          </Card>
        )}

        {product && (
          <div className="space-y-6">
            {/* Variant Options Display */}
            {product.variant_options && product.variant_options.length > 0 && (
              <Card className="bg-blue-50 border-blue-200">
                <CardContent className="p-4">
                  <h3 className="text-lg font-semibold text-blue-800 mb-3">Product Variant</h3>
                  <div className="grid grid-cols-2 gap-3">
                    {product.variant_options.map((option, index) => (
                      <div key={index} className="bg-white p-3 rounded-lg border border-blue-200">
                        <div className="text-sm font-medium text-blue-700">{option.option_name}</div>
                        <div className="text-lg font-bold text-blue-900">{option.option_value}</div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Product Information Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Left Column - Product Image */}
              <div className="space-y-4">
                {product.images && product.images.length > 0 && (
                  <Card>
                    <CardContent className="p-4">
                      <div className="relative group cursor-pointer" onClick={() => setShowImageGallery(true)}>
                        <img
                          src={product.images[0].image_url || product.images[0].standard_url}
                          alt={product.name}
                          className="w-full h-auto rounded-lg object-cover transition-transform duration-200 group-hover:scale-105"
                          onError={(e) => {
                            const target = e.target as HTMLImageElement;
                            target.style.display = 'none';
                          }}
                        />
                        {/* Overlay with zoom icon */}
                        <div className="absolute inset-0 bg-black bg-opacity-0 group-hover:bg-opacity-20 transition-all duration-200 rounded-lg flex items-center justify-center">
                          <div className="opacity-0 group-hover:opacity-100 transition-opacity duration-200 bg-white rounded-full p-3 shadow-lg">
                            <i className="fas fa-search-plus text-xl text-gray-700"></i>
                          </div>
                        </div>
                        {/* Multiple images indicator */}
                        {product.images.length > 1 && (
                          <div className="absolute top-2 right-2 bg-black bg-opacity-70 text-white px-2 py-1 rounded-full text-xs">
                            <i className="fas fa-images mr-1"></i>
                            {product.images.length}
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                )}

                {/* Product Links */}
                <div className="space-y-2">
                  {product.custom_url?.url && (
                    <Button 
                      variant="outline" 
                      className="w-full"
                      onClick={() => window.open(`https://superpharmacyplus.com.au${product.custom_url?.url}`, '_blank')}
                    >
                      <i className="fas fa-external-link-alt mr-2"></i>
                      View on Website
                    </Button>
                  )}
                </div>
              </div>

              {/* Right Column - Product Details */}
              <div className="space-y-4">
                <Card>
                  <CardContent className="p-4 space-y-4">
                    <div>
                      <h2 className="text-xl font-bold text-gray-900 mb-2">{product.name}</h2>
                      <div className="flex items-center space-x-4 text-sm text-gray-500 mb-3">
                        <span className="font-mono bg-gray-100 px-2 py-1 rounded">SKU: {product.sku}</span>
                        {product.upc && (
                          <span className="font-mono bg-gray-100 px-2 py-1 rounded">UPC: {product.upc}</span>
                        )}
                        {product.gtin && (
                          <span className="font-mono bg-gray-100 px-2 py-1 rounded">GTIN: {product.gtin}</span>
                        )}
                      </div>
                      {formatPrice(product.price, product.sale_price)}
                    </div>

                    {product.inventory_level !== undefined && (
                      <div className="flex items-center space-x-2">
                        <span className="text-sm font-medium text-gray-700">Stock Level:</span>
                        <Badge variant={product.inventory_level > 0 ? "default" : "destructive"}>
                          {product.inventory_level} units
                        </Badge>
                      </div>
                    )}

                    {product.bin_picking_number && (
                      <div className="flex items-center space-x-2">
                        <span className="text-sm font-medium text-gray-700">Bin Location:</span>
                        <Badge variant="outline" className="font-mono">
                          {product.bin_picking_number}
                        </Badge>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Product Description */}
                {product.description && (
                  <Card>
                    <CardContent className="p-4">
                      <h3 className="text-lg font-semibold mb-3">Description</h3>
                      <div className="text-sm text-gray-700 leading-relaxed">
                        {truncateDescription(product.description, 300)}
                      </div>
                    </CardContent>
                  </Card>
                )}
              </div>
            </div>
          </div>
        )}
      </DialogContent>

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
    </Dialog>
  );
}