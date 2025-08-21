import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import type { BigCommerceProductImage } from "@shared/schema";

interface ImageGalleryModalProps {
  isOpen: boolean;
  onClose: () => void;
  images: BigCommerceProductImage[];
  productName: string;
  initialImageIndex?: number;
}

export default function ImageGalleryModal({
  isOpen,
  onClose,
  images,
  productName,
  initialImageIndex = 0
}: ImageGalleryModalProps) {
  const [currentIndex, setCurrentIndex] = useState(initialImageIndex);
  const [isZoomed, setIsZoomed] = useState(false);

  // Safely handle images - could be null, undefined, or not an array
  const imageArray = Array.isArray(images) ? images : [];
  const validImages = imageArray.filter(img => img && (img.image_url || img.standard_url || img.zoom_url));
  
  if (validImages.length === 0) return null;

  const currentImage = validImages[currentIndex];
  
  // Safety check to prevent accessing undefined properties
  if (!currentImage) return null;
  const hasMultipleImages = validImages.length > 1;

  const goToPrevious = () => {
    setCurrentIndex((prev) => (prev === 0 ? validImages.length - 1 : prev - 1));
    setIsZoomed(false);
  };

  const goToNext = () => {
    setCurrentIndex((prev) => (prev === validImages.length - 1 ? 0 : prev + 1));
    setIsZoomed(false);
  };

  const toggleZoom = () => {
    setIsZoomed(!isZoomed);
  };

  const getImageUrl = (image: BigCommerceProductImage) => {
    // Handle potential undefined properties safely
    return image?.zoom_url || image?.standard_url || image?.image_url || '';
  };

  // Keyboard navigation
  useEffect(() => {
    const handleKeydown = (event: KeyboardEvent) => {
      if (!isOpen) return;
      
      switch (event.key) {
        case 'ArrowLeft':
          event.preventDefault();
          if (hasMultipleImages) goToPrevious();
          break;
        case 'ArrowRight':
          event.preventDefault();
          if (hasMultipleImages) goToNext();
          break;
        case 'Escape':
          event.preventDefault();
          onClose();
          break;
        case ' ':
          event.preventDefault();
          toggleZoom();
          break;
      }
    };

    document.addEventListener('keydown', handleKeydown);
    return () => document.removeEventListener('keydown', handleKeydown);
  }, [isOpen, hasMultipleImages, onClose]);

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-6xl w-full h-[90vh] p-0 overflow-hidden">
        <DialogTitle className="sr-only">Product Image Gallery - {productName}</DialogTitle>
        <DialogDescription className="sr-only">
          View and navigate through product images. Use arrow keys to navigate between images and spacebar to zoom.
        </DialogDescription>
        <div className="relative w-full h-full bg-black flex flex-col">
          {/* Header */}
          <div className="bg-white px-6 py-4 border-b">
            <div className="flex justify-between items-center">
              <div>
                <h3 className="text-lg font-semibold text-gray-900">{productName}</h3>
                {hasMultipleImages && (
                  <p className="text-sm text-gray-500">
                    Image {currentIndex + 1} of {validImages.length}
                  </p>
                )}
              </div>
              <div className="flex items-center space-x-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={toggleZoom}
                  className="flex items-center space-x-2"
                >
                  <i className={`fas ${isZoomed ? 'fa-search-minus' : 'fa-search-plus'}`}></i>
                  <span>{isZoomed ? 'Zoom Out' : 'Zoom In'}</span>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={onClose}
                  className="flex items-center space-x-2"
                >
                  <i className="fas fa-times"></i>
                  <span>Close</span>
                </Button>
              </div>
            </div>
          </div>

          {/* Image Display Area */}
          <div className="flex-1 relative overflow-auto">
            <div className="w-full h-full flex items-center justify-center p-4">
              <img
                src={getImageUrl(currentImage)}
                alt={`${productName} - Image ${currentIndex + 1}`}
                className={`
                  max-w-full max-h-full object-contain transition-transform duration-300 cursor-pointer
                  ${isZoomed ? 'transform scale-150' : 'transform scale-100'}
                `}
                onClick={toggleZoom}
                onError={(e) => {
                  (e.target as HTMLImageElement).src = 'https://via.placeholder.com/800x600?text=Image+Not+Available';
                }}
              />
            </div>

            {/* Navigation Arrows */}
            {hasMultipleImages && (
              <>
                <Button
                  variant="outline"
                  size="lg"
                  onClick={goToPrevious}
                  className="absolute left-4 top-1/2 transform -translate-y-1/2 bg-white/90 hover:bg-white shadow-lg"
                >
                  <span className="text-black font-bold text-2xl">&lt;</span>
                </Button>
                <Button
                  variant="outline"
                  size="lg"
                  onClick={goToNext}
                  className="absolute right-4 top-1/2 transform -translate-y-1/2 bg-white/90 hover:bg-white shadow-lg"
                >
                  <span className="text-black font-bold text-2xl">&gt;</span>
                </Button>
              </>
            )}
          </div>

          {/* Thumbnail Strip */}
          {hasMultipleImages && (
            <div className="bg-white border-t p-4">
              <div className="flex justify-center space-x-2 overflow-x-auto">
                {validImages.map((image, index) => (
                  <button
                    key={index}
                    onClick={() => {
                      setCurrentIndex(index);
                      setIsZoomed(false);
                    }}
                    className={`
                      flex-shrink-0 w-16 h-16 rounded-lg overflow-hidden border-2 transition-all duration-200
                      ${index === currentIndex 
                        ? 'border-blue-500 ring-2 ring-blue-200' 
                        : 'border-gray-300 hover:border-gray-400'
                      }
                    `}
                  >
                    <img
                      src={image?.thumbnail_url || image?.standard_url || image?.image_url || ''}
                      alt={`Thumbnail ${index + 1}`}
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = 'https://via.placeholder.com/64x64?text=No+Img';
                      }}
                    />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Keyboard Navigation Hint */}
          {hasMultipleImages && (
            <div className="absolute bottom-20 left-1/2 transform -translate-x-1/2 bg-black/70 text-white px-3 py-1 rounded-full text-sm">
              Use ← → keys to navigate
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}