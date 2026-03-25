import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Phone, Key, Webhook, Save, Eye, EyeOff, Bot, Copy } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Textarea } from "@/components/ui/textarea";

interface CloudTalkSettings {
  id?: number;
  accessKeyId?: string;
  accessKeySecret?: string;
  webhookSecret?: string;
  defaultCallerId?: string;
}

export default function CloudTalkSettings() {
  const { toast } = useToast();
  const [showSecrets, setShowSecrets] = useState(false);
  const [accessKeyId, setAccessKeyId] = useState("");
  const [accessKeySecret, setAccessKeySecret] = useState("");
  const [defaultCallerId, setDefaultCallerId] = useState("");

  const { data: settings, isLoading } = useQuery<CloudTalkSettings>({
    queryKey: ["/api/cloudtalk/settings"],
  });

  const saveMutation = useMutation({
    mutationFn: async (data: Partial<CloudTalkSettings>) => {
      const response = await apiRequest("POST", "/api/cloudtalk/settings", data);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/cloudtalk/settings"] });
      toast({
        title: "Settings Saved",
        description: "CloudTalk settings have been updated successfully",
      });
      // Clear sensitive fields
      setAccessKeyId("");
      setAccessKeySecret("");
    },
    onError: (error: any) => {
      toast({
        title: "Save Failed",
        description: error.message || "Unable to save settings",
        variant: "destructive",
      });
    },
  });

  const handleSave = () => {
    const updates: Partial<CloudTalkSettings> = {};
    
    if (accessKeyId.trim()) {
      updates.accessKeyId = accessKeyId.trim();
    }
    
    if (accessKeySecret.trim()) {
      updates.accessKeySecret = accessKeySecret.trim();
    }
    
    if (defaultCallerId.trim()) {
      updates.defaultCallerId = defaultCallerId.trim();
    }

    if (Object.keys(updates).length === 0) {
      toast({
        title: "No Changes",
        description: "Please enter at least one setting to update",
        variant: "destructive",
      });
      return;
    }

    saveMutation.mutate(updates);
  };

  const webhookUrl = `${window.location.origin}/api/cloudtalk/webhook`;
  const voiceAgentUrl = `${window.location.origin}/cloudtalk/order-status`;
  const voiceAgentPrompt = `When the caller provides both an order number and an email address and asks about order status, tracking, or delivery, call the check_order_status tool, then explain the status and tracking details in simple language.`;
  const voiceAgentToolConfig = `Method: POST
URL: ${voiceAgentUrl}
Headers:
  Content-Type: application/json
  X-Webhook-Secret: <value of CLOUDTALK_WEBHOOK_SECRET secret>
Body parameters:
  order_number  — extracted order number from the caller
  email         — extracted email address from the caller

Example response:
{
  "found": true,
  "order_number": "123456",
  "status": "Shipped",
  "tracking_numbers": ["ABC123456789"],
  "carrier": "Australia Post"
}`;

  return (
    <div className="container max-w-4xl py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold mb-2">CloudTalk Settings</h1>
        <p className="text-muted-foreground">
          Configure your CloudTalk telephony integration
        </p>
      </div>

      <Alert className="mb-6">
        <Key className="h-4 w-4" />
        <AlertDescription>
          <strong>Recommended:</strong> Store sensitive credentials in Replit Secrets instead of the database.
          Add <code className="bg-muted px-1 py-0.5 rounded">CLOUDTALK_ACCESS_KEY_ID</code> and{" "}
          <code className="bg-muted px-1 py-0.5 rounded">CLOUDTALK_ACCESS_KEY_SECRET</code> to your Replit Secrets.
          The system will automatically use those values when available.
        </AlertDescription>
      </Alert>

      <div className="space-y-6">
        {/* API Credentials */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Key className="h-5 w-5" />
              API Credentials
            </CardTitle>
            <CardDescription>
              CloudTalk API authentication credentials (optional if using Replit Secrets)
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="accessKeyId">Access Key ID</Label>
              <Input
                id="accessKeyId"
                type={showSecrets ? "text" : "password"}
                placeholder="Enter CloudTalk Access Key ID"
                value={accessKeyId}
                onChange={(e) => setAccessKeyId(e.target.value)}
                data-testid="input-access-key-id"
              />
              <p className="text-xs text-muted-foreground">
                Used for HTTP Basic Authentication (username)
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="accessKeySecret">Access Key Secret</Label>
              <Input
                id="accessKeySecret"
                type={showSecrets ? "text" : "password"}
                placeholder="Enter CloudTalk Access Key Secret"
                value={accessKeySecret}
                onChange={(e) => setAccessKeySecret(e.target.value)}
                data-testid="input-access-key-secret"
              />
              <p className="text-xs text-muted-foreground">
                Used for HTTP Basic Authentication (password)
              </p>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowSecrets(!showSecrets)}
              data-testid="button-toggle-secrets"
            >
              {showSecrets ? <EyeOff className="h-4 w-4 mr-2" /> : <Eye className="h-4 w-4 mr-2" />}
              {showSecrets ? "Hide" : "Show"} Credentials
            </Button>
          </CardContent>
        </Card>

        {/* Phone Settings */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Phone className="h-5 w-5" />
              Phone Settings
            </CardTitle>
            <CardDescription>
              Configure default phone number and calling preferences
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="defaultCallerId">Default Caller ID</Label>
              <Input
                id="defaultCallerId"
                type="tel"
                placeholder="+61400000000"
                value={defaultCallerId || settings?.defaultCallerId || ""}
                onChange={(e) => setDefaultCallerId(e.target.value)}
                data-testid="input-default-caller-id"
              />
              <p className="text-xs text-muted-foreground">
                Phone number to use as caller ID when initiating calls (E.164 format)
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Webhook Configuration */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Webhook className="h-5 w-5" />
              Webhook Configuration
            </CardTitle>
            <CardDescription>
              Configure CloudTalk webhooks to receive call events
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Webhook URL</Label>
              <div className="flex gap-2">
                <Input
                  value={webhookUrl}
                  readOnly
                  className="font-mono text-sm"
                  data-testid="input-webhook-url"
                />
                <Button
                  variant="outline"
                  onClick={() => {
                    navigator.clipboard.writeText(webhookUrl);
                    toast({
                      title: "Copied",
                      description: "Webhook URL copied to clipboard",
                    });
                  }}
                  data-testid="button-copy-webhook"
                >
                  Copy
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Add this URL to your CloudTalk webhook configuration to receive call events
              </p>
            </div>

            {settings?.webhookSecret && (
              <div className="space-y-2">
                <Label>Webhook Secret</Label>
                <Input
                  value={showSecrets ? settings.webhookSecret : "••••••••••••••••"}
                  readOnly
                  className="font-mono text-sm"
                  data-testid="input-webhook-secret"
                />
                <p className="text-xs text-muted-foreground">
                  Use this secret to verify webhook requests from CloudTalk
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Save Button */}
        <div className="flex justify-end">
          <Button
            onClick={handleSave}
            disabled={saveMutation.isPending}
            data-testid="button-save-settings"
          >
            <Save className="h-4 w-4 mr-2" />
            {saveMutation.isPending ? "Saving..." : "Save Settings"}
          </Button>
        </div>

        {/* Voice Agent Configuration */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Bot className="h-5 w-5" />
              Voice Agent Configuration
            </CardTitle>
            <CardDescription>
              Setup details for the CloudTalk VoiceAgent Tool that lets callers check order status by phone
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <Alert>
              <Key className="h-4 w-4" />
              <AlertDescription>
                Before configuring CloudTalk, add <code className="bg-muted px-1 py-0.5 rounded">CLOUDTALK_WEBHOOK_SECRET</code> to your Replit Secrets. Set it to a long random string, then use that same value in the CloudTalk Tool header below.
              </AlertDescription>
            </Alert>

            <div className="space-y-2">
              <Label>Webhook URL</Label>
              <div className="flex gap-2">
                <Input
                  value={voiceAgentUrl}
                  readOnly
                  className="font-mono text-sm"
                />
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => {
                    navigator.clipboard.writeText(voiceAgentUrl);
                    toast({ title: "Copied", description: "Webhook URL copied to clipboard" });
                  }}
                >
                  <Copy className="h-4 w-4" />
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Use this as the Tool URL in CloudTalk VoiceAgent Tool settings (method: POST)
              </p>
            </div>

            <div className="space-y-2">
              <Label>Required Auth Header</Label>
              <div className="flex gap-2">
                <Input
                  value="X-Webhook-Secret: <your CLOUDTALK_WEBHOOK_SECRET value>"
                  readOnly
                  className="font-mono text-sm"
                />
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => {
                    navigator.clipboard.writeText("X-Webhook-Secret");
                    toast({ title: "Copied", description: "Header name copied to clipboard" });
                  }}
                >
                  <Copy className="h-4 w-4" />
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Add this as a custom header in the CloudTalk Tool. The value must match <code className="bg-muted px-1 py-0.5 rounded">CLOUDTALK_WEBHOOK_SECRET</code>.
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Tool Configuration Template</Label>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    navigator.clipboard.writeText(voiceAgentToolConfig);
                    toast({ title: "Copied", description: "Tool config copied to clipboard" });
                  }}
                >
                  <Copy className="h-4 w-4 mr-2" />
                  Copy
                </Button>
              </div>
              <Textarea
                value={voiceAgentToolConfig}
                readOnly
                className="font-mono text-xs min-h-[160px] resize-none"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Suggested VoiceAgent Prompt</Label>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    navigator.clipboard.writeText(voiceAgentPrompt);
                    toast({ title: "Copied", description: "Prompt copied to clipboard" });
                  }}
                >
                  <Copy className="h-4 w-4 mr-2" />
                  Copy
                </Button>
              </div>
              <Textarea
                value={voiceAgentPrompt}
                readOnly
                className="text-sm min-h-[80px] resize-none"
              />
            </div>

            <div className="rounded-md border p-4 bg-muted/40 space-y-1 text-sm">
              <p className="font-medium">Body parameters CloudTalk should map:</p>
              <ul className="list-disc list-inside text-muted-foreground space-y-0.5">
                <li><code className="bg-muted px-1 py-0.5 rounded">order_number</code> — the order number extracted from the caller</li>
                <li><code className="bg-muted px-1 py-0.5 rounded">email</code> — the email address extracted from the caller</li>
              </ul>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
