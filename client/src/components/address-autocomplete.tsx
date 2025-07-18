import { useState, useRef, useEffect } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MapPin, Search } from "lucide-react";
import { cn } from "@/lib/utils";

interface AddressSuggestion {
  description: string;
  placeId?: string;
  structured?: {
    street?: string;
    suburb?: string;
    city?: string;
    state?: string;
    postcode?: string;
    country?: string;
  };
}

interface AddressAutocompleteProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  onAddressSelect?: (address: AddressSuggestion) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  savedAddresses?: Array<{
    street: string;
    street2?: string;
    city: string;
    state: string;
    zipCode: string;
    country: string;
  }>;
}

// Common Australian suburbs and cities for autocomplete
const AUSTRALIAN_LOCATIONS = [
  // Major Cities
  { city: "Sydney", state: "New South Wales", postcode: "2000" },
  { city: "Melbourne", state: "Victoria", postcode: "3000" },
  { city: "Brisbane", state: "Queensland", postcode: "4000" },
  { city: "Perth", state: "Western Australia", postcode: "6000" },
  { city: "Adelaide", state: "South Australia", postcode: "5000" },
  { city: "Hobart", state: "Tasmania", postcode: "7000" },
  { city: "Darwin", state: "Northern Territory", postcode: "0800" },
  { city: "Canberra", state: "Australian Capital Territory", postcode: "2600" },
  
  // Popular Sydney Suburbs
  { suburb: "Parramatta", city: "Sydney", state: "New South Wales", postcode: "2150" },
  { suburb: "Bondi", city: "Sydney", state: "New South Wales", postcode: "2026" },
  { suburb: "Chatswood", city: "Sydney", state: "New South Wales", postcode: "2067" },
  { suburb: "Surry Hills", city: "Sydney", state: "New South Wales", postcode: "2010" },
  
  // Popular Melbourne Suburbs
  { suburb: "St Kilda", city: "Melbourne", state: "Victoria", postcode: "3182" },
  { suburb: "Richmond", city: "Melbourne", state: "Victoria", postcode: "3121" },
  { suburb: "South Yarra", city: "Melbourne", state: "Victoria", postcode: "3141" },
  
  // Popular Brisbane Suburbs
  { suburb: "Fortitude Valley", city: "Brisbane", state: "Queensland", postcode: "4006" },
  { suburb: "West End", city: "Brisbane", state: "Queensland", postcode: "4101" },
  { suburb: "Southbank", city: "Brisbane", state: "Queensland", postcode: "4101" },
];

export function AddressAutocomplete({
  id,
  label,
  value,
  onChange,
  onAddressSelect,
  placeholder = "Start typing an address...",
  disabled = false,
  className,
  savedAddresses = []
}: AddressAutocompleteProps) {
  const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [isLoading, setIsLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const suggestionsRef = useRef<HTMLDivElement>(null);

  // Check if Google Places API is available
  const isGooglePlacesAvailable = typeof window !== 'undefined' && 
    window.google && 
    window.google.maps && 
    window.google.maps.places;

  useEffect(() => {
    // Handle clicks outside to close suggestions
    const handleClickOutside = (event: MouseEvent) => {
      if (
        suggestionsRef.current && 
        !suggestionsRef.current.contains(event.target as Node) &&
        inputRef.current &&
        !inputRef.current.contains(event.target as Node)
      ) {
        setShowSuggestions(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const generateSuggestions = (searchText: string) => {
    const search = searchText.toLowerCase();
    const suggestions: AddressSuggestion[] = [];

    // Search in saved addresses first
    if (savedAddresses.length > 0) {
      const savedSuggestions = savedAddresses
        .filter(addr => 
          addr.street.toLowerCase().includes(search) ||
          addr.city.toLowerCase().includes(search) ||
          addr.state.toLowerCase().includes(search) ||
          addr.zipCode.includes(search)
        )
        .map(addr => ({
          description: `${addr.street}${addr.street2 ? ' ' + addr.street2 : ''}, ${addr.city} ${addr.state} ${addr.zipCode}`,
          structured: {
            street: addr.street,
            city: addr.city,
            state: addr.state,
            postcode: addr.zipCode,
            country: addr.country
          }
        }));
      
      suggestions.push(...savedSuggestions);
    }

    // Search in Australian locations
    const locationSuggestions = AUSTRALIAN_LOCATIONS
      .filter(loc => {
        const cityMatch = loc.city?.toLowerCase().includes(search);
        const suburbMatch = loc.suburb?.toLowerCase().includes(search);
        const stateMatch = loc.state.toLowerCase().includes(search);
        const postcodeMatch = loc.postcode.includes(search);
        
        return cityMatch || suburbMatch || stateMatch || postcodeMatch;
      })
      .map(loc => {
        const description = loc.suburb 
          ? `${loc.suburb}, ${loc.city} ${loc.state} ${loc.postcode}`
          : `${loc.city} ${loc.state} ${loc.postcode}`;
          
        return {
          description,
          structured: {
            suburb: loc.suburb,
            city: loc.city,
            state: loc.state,
            postcode: loc.postcode,
            country: "Australia"
          }
        };
      });

    suggestions.push(...locationSuggestions);

    // Remove duplicates
    const uniqueSuggestions = suggestions.filter((suggestion, index, self) =>
      index === self.findIndex(s => s.description === suggestion.description)
    );

    return uniqueSuggestions.slice(0, 5); // Limit to 5 suggestions
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newValue = e.target.value;
    onChange(newValue);

    if (newValue.length > 2) {
      setIsLoading(true);
      
      // If Google Places is available and we have an API key, use it
      if (isGooglePlacesAvailable && import.meta.env.VITE_GOOGLE_MAPS_API_KEY) {
        // Use Google Places Autocomplete
        const service = new window.google.maps.places.AutocompleteService();
        service.getPlacePredictions(
          {
            input: newValue,
            componentRestrictions: { country: 'au' }, // Restrict to Australia
            types: ['address']
          },
          (predictions, status) => {
            setIsLoading(false);
            if (status === window.google.maps.places.PlacesServiceStatus.OK && predictions) {
              const googleSuggestions = predictions.map(prediction => ({
                description: prediction.description,
                placeId: prediction.place_id
              }));
              setSuggestions(googleSuggestions);
              setShowSuggestions(true);
              setSelectedIndex(-1);
            } else {
              // Fallback to local suggestions
              const localSuggestions = generateSuggestions(newValue);
              setSuggestions(localSuggestions);
              setShowSuggestions(localSuggestions.length > 0);
              setSelectedIndex(-1);
            }
          }
        );
      } else {
        // Use local suggestions
        setTimeout(() => {
          const localSuggestions = generateSuggestions(newValue);
          setSuggestions(localSuggestions);
          setShowSuggestions(localSuggestions.length > 0);
          setSelectedIndex(-1);
          setIsLoading(false);
        }, 100); // Small delay to simulate loading
      }
    } else {
      setSuggestions([]);
      setShowSuggestions(false);
      setIsLoading(false);
    }
  };

  const handleSuggestionClick = (suggestion: AddressSuggestion) => {
    onChange(suggestion.description);
    setShowSuggestions(false);
    
    if (onAddressSelect) {
      onAddressSelect(suggestion);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showSuggestions || suggestions.length === 0) return;

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setSelectedIndex(prev => 
          prev < suggestions.length - 1 ? prev + 1 : prev
        );
        break;
      case 'ArrowUp':
        e.preventDefault();
        setSelectedIndex(prev => prev > 0 ? prev - 1 : -1);
        break;
      case 'Enter':
        e.preventDefault();
        if (selectedIndex >= 0 && selectedIndex < suggestions.length) {
          handleSuggestionClick(suggestions[selectedIndex]);
        }
        break;
      case 'Escape':
        setShowSuggestions(false);
        setSelectedIndex(-1);
        break;
    }
  };

  return (
    <div className={cn("space-y-2 relative", className)}>
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input
          ref={inputRef}
          id={id}
          type="text"
          value={value}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          onFocus={() => {
            if (value.length > 2 && suggestions.length > 0) {
              setShowSuggestions(true);
            }
          }}
          placeholder={placeholder}
          disabled={disabled}
          className="pr-8"
        />
        <div className="absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none">
          {isLoading ? (
            <div className="animate-spin h-4 w-4 border-2 border-gray-300 border-t-blue-600 rounded-full" />
          ) : (
            <Search className="h-4 w-4 text-gray-400" />
          )}
        </div>
      </div>
      
      {showSuggestions && suggestions.length > 0 && (
        <div 
          ref={suggestionsRef}
          className="absolute z-50 w-full bg-white border border-gray-200 rounded-md shadow-lg mt-1 max-h-60 overflow-auto"
        >
          {suggestions.map((suggestion, index) => (
            <div
              key={index}
              className={cn(
                "px-3 py-2 cursor-pointer flex items-start gap-2 hover:bg-gray-100",
                selectedIndex === index && "bg-gray-100"
              )}
              onClick={() => handleSuggestionClick(suggestion)}
              onMouseEnter={() => setSelectedIndex(index)}
            >
              <MapPin className="h-4 w-4 text-gray-400 mt-0.5 flex-shrink-0" />
              <span className="text-sm">{suggestion.description}</span>
            </div>
          ))}
          {!isGooglePlacesAvailable && !import.meta.env.VITE_GOOGLE_MAPS_API_KEY && (
            <div className="px-3 py-2 text-xs text-gray-500 border-t">
              For better suggestions, add Google Maps API key
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// Type definitions for Google Places API
declare global {
  interface Window {
    google: {
      maps: {
        places: {
          AutocompleteService: new () => {
            getPlacePredictions: (
              request: {
                input: string;
                componentRestrictions?: { country: string };
                types?: string[];
              },
              callback: (
                predictions: Array<{
                  description: string;
                  place_id: string;
                }> | null,
                status: string
              ) => void
            ) => void;
          };
          PlacesServiceStatus: {
            OK: string;
          };
        };
      };
    };
  }
}