import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useQuery } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Phone, MessageSquare, PhoneIncoming, PhoneOutgoing, ExternalLink, Clock } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { Button } from "@/components/ui/button";

interface CloudTalkHistoryModalProps {
  phoneNumber: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface Interaction {
  id: number;
  type: string;
  direction: string;
  duration: number | null;
  status: string;
  notes: string | null;
  recordingUrl: string | null;
  createdAt: string;
  externalId: string | null;
}

export function CloudTalkHistoryModal({ phoneNumber, open, onOpenChange }: CloudTalkHistoryModalProps) {
  const { data, isLoading } = useQuery<{ interactions: Interaction[] }>({
    queryKey: ["/api/cloudtalk/interactions", phoneNumber],
    queryFn: async () => {
      const response = await fetch(`/api/cloudtalk/interactions/${encodeURIComponent(phoneNumber)}?type=phone`);
      if (!response.ok) {
        throw new Error('Failed to fetch interactions');
      }
      return response.json();
    },
    enabled: open && !!phoneNumber,
  });

  const interactions = data?.interactions || [];

  const getInteractionIcon = (type: string, direction: string) => {
    if (type === 'sms') {
      return <MessageSquare className="h-4 w-4" />;
    }
    return direction === 'inbound' 
      ? <PhoneIncoming className="h-4 w-4" />
      : <PhoneOutgoing className="h-4 w-4" />;
  };

  const getInteractionColor = (type: string, status: string) => {
    if (type === 'sms') return 'bg-blue-500';
    if (status === 'completed') return 'bg-green-500';
    if (status === 'missed' || status === 'failed') return 'bg-red-500';
    return 'bg-gray-500';
  };

  const formatDuration = (seconds: number | null) => {
    if (!seconds) return 'N/A';
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[80vh]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Phone className="h-5 w-5" />
            Communication History - {phoneNumber}
          </DialogTitle>
        </DialogHeader>

        {isLoading ? (
          <div className="flex items-center justify-center py-8">
            <div className="text-muted-foreground">Loading interactions...</div>
          </div>
        ) : interactions.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <Phone className="h-12 w-12 text-muted-foreground mb-4" />
            <p className="text-muted-foreground">No communication history found</p>
            <p className="text-sm text-muted-foreground mt-2">
              Calls and SMS messages will appear here
            </p>
          </div>
        ) : (
          <ScrollArea className="h-[500px] pr-4">
            <div className="space-y-4">
              {interactions.map((interaction) => (
                <div
                  key={interaction.id}
                  className="flex gap-4 p-4 border rounded-lg hover:bg-muted/50 transition-colors"
                  data-testid={`interaction-${interaction.id}`}
                >
                  <div className="flex-shrink-0">
                    <div className={`p-2 rounded-full ${getInteractionColor(interaction.type, interaction.status)} text-white`}>
                      {getInteractionIcon(interaction.type, interaction.direction)}
                    </div>
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-medium capitalize">
                            {interaction.type === 'sms' ? 'SMS Message' : 'Phone Call'}
                          </span>
                          <Badge variant="outline" className="capitalize">
                            {interaction.direction}
                          </Badge>
                          <Badge variant={interaction.status === 'completed' ? 'default' : 'secondary'}>
                            {interaction.status}
                          </Badge>
                        </div>

                        {interaction.type === 'call' && interaction.duration !== null && (
                          <div className="flex items-center gap-1 text-sm text-muted-foreground mb-2">
                            <Clock className="h-3 w-3" />
                            <span>Duration: {formatDuration(interaction.duration)}</span>
                          </div>
                        )}

                        {interaction.notes && (
                          <p className="text-sm text-muted-foreground mt-2">
                            {interaction.notes}
                          </p>
                        )}

                        {interaction.recordingUrl && (
                          <Button
                            variant="link"
                            size="sm"
                            className="p-0 h-auto mt-2"
                            onClick={() => window.open(interaction.recordingUrl!, '_blank')}
                            data-testid={`recording-link-${interaction.id}`}
                          >
                            <ExternalLink className="h-3 w-3 mr-1" />
                            Listen to Recording
                          </Button>
                        )}
                      </div>

                      <div className="text-xs text-muted-foreground text-right whitespace-nowrap">
                        {formatDistanceToNow(new Date(interaction.createdAt), { addSuffix: true })}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </ScrollArea>
        )}
      </DialogContent>
    </Dialog>
  );
}
