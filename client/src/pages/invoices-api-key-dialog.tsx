import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Key, Loader2, AlertTriangle, CheckCircle } from 'lucide-react';

interface ApiKeyDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUpdateApiKey: (apiKey: string) => Promise<void>;
  isUpdating: boolean;
}

export function ApiKeyDialog({ open, onOpenChange, onUpdateApiKey, isUpdating }: ApiKeyDialogProps) {
  const [newApiKey, setNewApiKey] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newApiKey.trim()) return;
    
    try {
      await onUpdateApiKey(newApiKey);
      setNewApiKey("");
    } catch (error) {
      // Error handling is done in parent component
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Key className="h-5 w-5" />
            Update SendGrid API Key
          </DialogTitle>
          <DialogDescription>
            Update your SendGrid API key to fix email delivery issues. The key will be validated before updating.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <Alert>
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription>
              <strong>Security:</strong> API keys are sensitive. Only update if you have email delivery issues.
            </AlertDescription>
          </Alert>

          <div className="space-y-2">
            <Label htmlFor="apiKey">SendGrid API Key</Label>
            <Input
              id="apiKey"
              type="password"
              placeholder="SG.xxxxxxxxxxxxxxxxxxxx..."
              value={newApiKey}
              onChange={(e) => setNewApiKey(e.target.value)}
              disabled={isUpdating}
            />
            <p className="text-sm text-muted-foreground">
              Must start with "SG." and be at least 60 characters long
            </p>
          </div>

          <div className="bg-muted p-3 rounded-lg text-sm">
            <h4 className="font-medium mb-2 flex items-center gap-2">
              <CheckCircle className="h-4 w-4" />
              What happens next:
            </h4>
            <ul className="space-y-1 text-muted-foreground">
              <li>• API key will be validated with SendGrid</li>
              <li>• Account information will be verified</li>
              <li>• System will switch to the new key if valid</li>
              <li>• Test email functionality after update</li>
            </ul>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isUpdating}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!newApiKey.trim() || isUpdating}
            >
              {isUpdating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  Updating...
                </>
              ) : (
                <>
                  <Key className="h-4 w-4 mr-2" />
                  Update API Key
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}