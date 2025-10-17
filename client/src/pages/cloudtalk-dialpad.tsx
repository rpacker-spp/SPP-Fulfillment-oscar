import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Phone, Delete, PhoneCall, MessageSquare, Clock, User } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatDistanceToNow } from "date-fns";
import { CloudTalkHistoryModal } from "@/components/cloudtalk-history-modal";

interface Interaction {
  id: number;
  type: string;
  direction: string;
  phoneNumber: string;
  duration: number | null;
  status: string;
  notes: string | null;
  createdAt: string;
  agentName: string | null;
}

export default function CloudTalkDialpad() {
  const { toast } = useToast();
  const [phoneNumber, setPhoneNumber] = useState("");
  const [selectedPhone, setSelectedPhone] = useState<string | null>(null);
  const [historyModalOpen, setHistoryModalOpen] = useState(false);

  const { data: recentInteractions } = useQuery<{ interactions: Interaction[] }>({
    queryKey: ["/api/cloudtalk/recent-interactions"],
    queryFn: async () => {
      const response = await fetch("/api/cloudtalk/recent-interactions?limit=20");
      if (!response.ok) {
        throw new Error('Failed to fetch recent interactions');
      }
      return response.json();
    },
    refetchInterval: 30000, // Refresh every 30 seconds
  });

  const callMutation = useMutation({
    mutationFn: async ({ phone, agentId }: { phone: string; agentId: string }) => {
      const response = await apiRequest("POST", "/api/cloudtalk/call", {
        phoneNumber: phone,
        agentId,
        notes: "Call initiated from dialpad"
      });
      return response.json();
    },
    onSuccess: (data: any) => {
      if (data.success) {
        toast({
          title: "Call Initiated",
          description: `Calling ${phoneNumber}...`,
        });
        queryClient.invalidateQueries({ queryKey: ["/api/cloudtalk/recent-interactions"] });
        setPhoneNumber("");
      } else {
        toast({
          title: "Call Failed",
          description: data.error || "Unable to initiate call",
          variant: "destructive",
        });
      }
    },
    onError: (error: any) => {
      toast({
        title: "Call Failed",
        description: error.message || "Unable to initiate call",
        variant: "destructive",
      });
    },
  });

  const smsMutation = useMutation({
    mutationFn: async ({ phone, message, sender }: { phone: string; message: string; sender: string }) => {
      const response = await apiRequest("POST", "/api/cloudtalk/sms", {
        phoneNumber: phone,
        message,
        sender
      });
      return response.json();
    },
    onSuccess: (data: any) => {
      if (data.success) {
        toast({
          title: "SMS Sent",
          description: `Message sent successfully`,
        });
        queryClient.invalidateQueries({ queryKey: ["/api/cloudtalk/recent-interactions"] });
      } else {
        toast({
          title: "SMS Failed",
          description: data.error || "Unable to send SMS",
          variant: "destructive",
        });
      }
    },
    onError: (error: any) => {
      toast({
        title: "SMS Failed",
        description: error.message || "Unable to send SMS",
        variant: "destructive",
      });
    },
  });

  const handleDialpadClick = (digit: string) => {
    setPhoneNumber(prev => prev + digit);
  };

  const handleBackspace = () => {
    setPhoneNumber(prev => prev.slice(0, -1));
  };

  const handleClear = () => {
    setPhoneNumber("");
  };

  const handleCall = () => {
    if (!phoneNumber.trim()) {
      toast({
        title: "Invalid Number",
        description: "Please enter a phone number",
        variant: "destructive",
      });
      return;
    }
    
    const agentId = window.prompt("Enter CloudTalk Agent ID:", "");
    if (!agentId || agentId.trim() === "") {
      toast({
        title: "Agent ID Required",
        description: "Please provide a CloudTalk Agent ID",
        variant: "destructive",
      });
      return;
    }
    
    callMutation.mutate({ phone: phoneNumber, agentId: agentId.trim() });
  };

  const handleSms = () => {
    if (!phoneNumber.trim()) {
      toast({
        title: "Invalid Number",
        description: "Please enter a phone number",
        variant: "destructive",
      });
      return;
    }
    
    const sender = window.prompt("Enter CloudTalk Sender Number (e.g., +61...):", "");
    if (!sender || sender.trim() === "") {
      toast({
        title: "Sender Required",
        description: "Please provide a CloudTalk sender number",
        variant: "destructive",
      });
      return;
    }
    
    const message = window.prompt(`Send SMS to ${phoneNumber}:`, "");
    if (!message || message.trim() === "") {
      return;
    }
    
    smsMutation.mutate({ phone: phoneNumber, message: message.trim(), sender: sender.trim() });
  };

  const handleQuickDial = (phone: string) => {
    setPhoneNumber(phone);
  };

  const handleViewHistory = (phone: string) => {
    setSelectedPhone(phone);
    setHistoryModalOpen(true);
  };

  const dialpadButtons = [
    '1', '2', '3',
    '4', '5', '6',
    '7', '8', '9',
    '*', '0', '#'
  ];

  return (
    <div className="container max-w-7xl py-8">
      {selectedPhone && (
        <CloudTalkHistoryModal
          phoneNumber={selectedPhone}
          open={historyModalOpen}
          onOpenChange={setHistoryModalOpen}
        />
      )}

      <div className="mb-8">
        <h1 className="text-3xl font-bold mb-2">CloudTalk Dialpad</h1>
        <p className="text-muted-foreground">
          Make calls and send SMS messages through CloudTalk
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Dialpad Card */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Phone className="h-5 w-5" />
              Dialpad
            </CardTitle>
            <CardDescription>
              Enter a phone number to call or send SMS
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Phone Number Display */}
            <div className="space-y-2">
              <Input
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="+61400000000"
                className="text-2xl text-center font-mono h-16"
                data-testid="input-phone-number"
              />
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleBackspace}
                  className="flex-1"
                  data-testid="button-backspace"
                >
                  <Delete className="h-4 w-4 mr-2" />
                  Backspace
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleClear}
                  className="flex-1"
                  data-testid="button-clear"
                >
                  Clear
                </Button>
              </div>
            </div>

            {/* Dialpad Grid */}
            <div className="grid grid-cols-3 gap-3">
              {dialpadButtons.map((digit) => (
                <Button
                  key={digit}
                  variant="outline"
                  size="lg"
                  onClick={() => handleDialpadClick(digit)}
                  className="h-16 text-2xl font-semibold"
                  data-testid={`dialpad-${digit}`}
                >
                  {digit}
                </Button>
              ))}
            </div>

            {/* Action Buttons */}
            <div className="grid grid-cols-2 gap-3 pt-4">
              <Button
                onClick={handleCall}
                disabled={callMutation.isPending || !phoneNumber.trim()}
                size="lg"
                className="h-14"
                data-testid="button-dialpad-call"
              >
                <PhoneCall className="h-5 w-5 mr-2" />
                {callMutation.isPending ? "Calling..." : "Call"}
              </Button>
              <Button
                onClick={handleSms}
                disabled={smsMutation.isPending || !phoneNumber.trim()}
                variant="secondary"
                size="lg"
                className="h-14"
                data-testid="button-dialpad-sms"
              >
                <MessageSquare className="h-5 w-5 mr-2" />
                {smsMutation.isPending ? "Sending..." : "SMS"}
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Recent Calls Card */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Clock className="h-5 w-5" />
              Recent Activity
            </CardTitle>
            <CardDescription>
              Recent calls and SMS messages
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3 max-h-[600px] overflow-y-auto">
              {!recentInteractions?.interactions || recentInteractions.interactions.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  No recent activity
                </div>
              ) : (
                recentInteractions.interactions.map((interaction) => (
                  <div
                    key={interaction.id}
                    className="flex items-start gap-3 p-3 border rounded-lg hover:bg-muted/50 transition-colors"
                    data-testid={`recent-interaction-${interaction.id}`}
                  >
                    <div className={`p-2 rounded-full ${
                      interaction.type === 'sms' ? 'bg-blue-500' : 
                      interaction.status === 'completed' ? 'bg-green-500' : 'bg-gray-500'
                    } text-white flex-shrink-0`}>
                      {interaction.type === 'sms' ? (
                        <MessageSquare className="h-4 w-4" />
                      ) : (
                        <Phone className="h-4 w-4" />
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="font-mono text-sm">{interaction.phoneNumber}</span>
                        <Badge variant="outline" className="capitalize text-xs">
                          {interaction.direction}
                        </Badge>
                      </div>
                      
                      {interaction.agentName && (
                        <div className="flex items-center gap-1 text-xs text-muted-foreground mb-1">
                          <User className="h-3 w-3" />
                          <span>{interaction.agentName}</span>
                        </div>
                      )}

                      {interaction.duration !== null && interaction.type === 'call' && (
                        <div className="text-xs text-muted-foreground mb-1">
                          Duration: {Math.floor(interaction.duration / 60)}m {interaction.duration % 60}s
                        </div>
                      )}

                      <div className="text-xs text-muted-foreground">
                        {formatDistanceToNow(new Date(interaction.createdAt), { addSuffix: true })}
                      </div>

                      <div className="flex gap-2 mt-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleQuickDial(interaction.phoneNumber)}
                          data-testid={`quick-dial-${interaction.id}`}
                        >
                          Call Back
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleViewHistory(interaction.phoneNumber)}
                          data-testid={`view-history-${interaction.id}`}
                        >
                          History
                        </Button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
