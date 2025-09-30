import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

interface UpdatePromptProps {
  onUpdate: () => void;
}

export function UpdatePrompt({ onUpdate }: UpdatePromptProps) {
  const [show, setShow] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);

  useEffect(() => {
    function handleUpdateAvailable() {
      setShow(true);
    }

    window.addEventListener('sw-update-available', handleUpdateAvailable);

    return () => {
      window.removeEventListener('sw-update-available', handleUpdateAvailable);
    };
  }, []);

  if (!show) return null;

  const handleUpdate = () => {
    setIsUpdating(true);
    // Signal that this is a user-triggered update
    window.dispatchEvent(new CustomEvent('sw-user-update'));
    onUpdate();
  };

  return (
    <div 
      className="fixed bottom-4 right-4 z-50 max-w-md animate-in slide-in-from-bottom-5"
      data-testid="update-prompt"
    >
      <Alert className="bg-blue-50 dark:bg-blue-950 border-blue-200 dark:border-blue-800">
        <AlertCircle className="h-4 w-4 text-blue-600 dark:text-blue-400" />
        <AlertTitle className="text-blue-900 dark:text-blue-100">
          Update Available
        </AlertTitle>
        <AlertDescription className="text-blue-800 dark:text-blue-200">
          A new version of OSCAR is ready. Refresh to get the latest features and fixes.
          <div className="mt-3 flex gap-2">
            <Button
              size="sm"
              onClick={handleUpdate}
              disabled={isUpdating}
              className="bg-blue-600 hover:bg-blue-700 text-white"
              data-testid="button-update-now"
            >
              {isUpdating ? (
                <>
                  <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                  Updating...
                </>
              ) : (
                <>
                  <RefreshCw className="mr-2 h-4 w-4" />
                  Update Now
                </>
              )}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setShow(false)}
              disabled={isUpdating}
              className="border-blue-300 dark:border-blue-700"
              data-testid="button-update-later"
            >
              Later
            </Button>
          </div>
        </AlertDescription>
      </Alert>
    </div>
  );
}
