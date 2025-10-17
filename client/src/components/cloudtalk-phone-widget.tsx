import { useState } from "react";
import { Phone, MessageSquare, History } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useQuery } from "@tanstack/react-query";
import { CloudTalkHistoryModal } from "@/components/cloudtalk-history-modal";

interface PhoneNumberWidgetProps {
  phoneNumber: string;
  orderId?: string;
  showHistory?: boolean;
  compact?: boolean;
  onHistoryClick?: () => void;
}

export function PhoneNumberWidget({
  phoneNumber,
  orderId,
  showHistory = true,
  compact = false,
  onHistoryClick
}: PhoneNumberWidgetProps) {
  const [isCallPending, setIsCallPending] = useState(false);
  const [isSmsPending, setIsSmsPending] = useState(false);
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const { toast } = useToast();

  // Fetch interaction count for this phone number
  const { data: interactionsData } = useQuery<{ interactions: any[] }>({
    queryKey: ["/api/cloudtalk/interactions", phoneNumber],
    queryFn: async () => {
      const response = await fetch(`/api/cloudtalk/interactions/${encodeURIComponent(phoneNumber)}?type=phone`);
      if (!response.ok) {
        throw new Error('Failed to fetch interactions');
      }
      return response.json();
    },
    enabled: showHistory && !!phoneNumber,
    refetchOnWindowFocus: false,
  });

  const interactionCount = interactionsData?.interactions?.length || 0;

  const handleCall = async () => {
    if (!phoneNumber) return;

    setIsCallPending(true);
    try {
      const response = await apiRequest(
        "POST",
        "/api/cloudtalk/call",
        {
          phoneNumber,
          orderId: orderId || undefined,
          notes: `Call initiated from order ${orderId || "search"}`
        }
      );

      const data: any = await response.json();
      if (data.success) {
        toast({
          title: "Call Initiated",
          description: `Calling ${phoneNumber}...`,
        });

        // Invalidate interactions to refresh count
        if (showHistory) {
          queryClient.invalidateQueries({ 
            queryKey: ["/api/cloudtalk/interactions", phoneNumber] 
          });
        }
      } else {
        // Handle API-level errors (success: false)
        toast({
          title: "Call Failed",
          description: data.error || data.message || "Unable to initiate call",
          variant: "destructive",
        });
      }
    } catch (error: any) {
      toast({
        title: "Call Failed",
        description: error.message || "Unable to initiate call",
        variant: "destructive",
      });
    } finally {
      setIsCallPending(false);
    }
  };

  const handleSms = async () => {
    if (!phoneNumber) return;

    // Simple prompt for SMS message (can be enhanced with a proper modal later)
    const message = window.prompt(`Send SMS to ${phoneNumber}:`, "");
    if (!message || message.trim() === "") {
      return; // User cancelled or entered empty message
    }

    setIsSmsPending(true);
    try {
      const response = await apiRequest(
        "POST",
        "/api/cloudtalk/sms",
        {
          phoneNumber,
          message: message.trim(),
          orderId: orderId || undefined
        }
      );

      const data: any = await response.json();
      if (data.success) {
        toast({
          title: "SMS Sent",
          description: `Message sent to ${phoneNumber}`,
        });

        // Invalidate interactions to refresh count
        if (showHistory) {
          queryClient.invalidateQueries({ 
            queryKey: ["/api/cloudtalk/interactions", phoneNumber] 
          });
        }
      } else {
        // Handle API-level errors (success: false)
        toast({
          title: "SMS Failed",
          description: data.error || data.message || "Unable to send SMS",
          variant: "destructive",
        });
      }
    } catch (error: any) {
      toast({
        title: "SMS Failed",
        description: error.message || "Unable to send SMS",
        variant: "destructive",
      });
    } finally {
      setIsSmsPending(false);
    }
  };

  const handleHistoryClick = () => {
    if (onHistoryClick) {
      onHistoryClick();
    } else {
      setHistoryModalOpen(true);
    }
  };

  if (!phoneNumber) return null;

  return (
    <>
      <CloudTalkHistoryModal 
        phoneNumber={phoneNumber}
        open={historyModalOpen}
        onOpenChange={setHistoryModalOpen}
      />
      
      <div 
        className={`flex items-center gap-2 ${compact ? 'text-sm' : ''}`}
        data-testid="cloudtalk-phone-widget"
      >
        <TooltipProvider>
        {/* Phone number display */}
        <span className="font-mono text-muted-foreground">
          {phoneNumber}
        </span>

        {/* Call button */}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size={compact ? "sm" : "icon"}
              onClick={handleCall}
              disabled={isCallPending}
              data-testid="button-call"
              className="h-8 w-8"
            >
              <Phone className={`${compact ? 'h-3 w-3' : 'h-4 w-4'} ${isCallPending ? 'animate-pulse' : ''}`} />
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            <p>Call {phoneNumber}</p>
          </TooltipContent>
        </Tooltip>

        {/* SMS button */}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size={compact ? "sm" : "icon"}
              onClick={handleSms}
              disabled={isSmsPending}
              data-testid="button-sms"
              className="h-8 w-8"
            >
              <MessageSquare className={`${compact ? 'h-3 w-3' : 'h-4 w-4'}`} />
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            <p>Send SMS to {phoneNumber}</p>
          </TooltipContent>
        </Tooltip>

        {/* History button with badge */}
        {showHistory && (
          <Tooltip>
            <TooltipTrigger asChild>
              <div className="relative">
                <Button
                  variant="ghost"
                  size={compact ? "sm" : "icon"}
                  onClick={handleHistoryClick}
                  data-testid="button-history"
                  className="h-8 w-8"
                >
                  <History className={`${compact ? 'h-3 w-3' : 'h-4 w-4'}`} />
                </Button>
                {interactionCount > 0 && (
                  <Badge 
                    variant="secondary" 
                    className="absolute -top-1 -right-1 h-5 w-5 flex items-center justify-center p-0 text-xs"
                    data-testid="badge-interaction-count"
                  >
                    {interactionCount > 9 ? '9+' : interactionCount}
                  </Badge>
                )}
              </div>
            </TooltipTrigger>
            <TooltipContent>
              <p>
                {interactionCount === 0 
                  ? 'No previous interactions'
                  : `${interactionCount} previous interaction${interactionCount !== 1 ? 's' : ''}`
                }
              </p>
            </TooltipContent>
          </Tooltip>
        )}
      </TooltipProvider>
    </div>
    </>
  );
}
