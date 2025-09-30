import { useQuery } from "@tanstack/react-query";
import { usePWA } from "@/hooks/usePWA";
import { useEffect, useState } from "react";

interface VersionInfo {
  version: string;
  buildId: string;
  environment: string;
  timestamp: string;
}

export function VersionIndicator() {
  const { getVersion } = usePWA();
  const [swVersion, setSwVersion] = useState<{ version: string; buildId: number } | null>(null);

  // Fetch server version
  const { data: serverVersion } = useQuery<VersionInfo>({
    queryKey: ['/api/version'],
    refetchInterval: 300000, // Refetch every 5 minutes
    retry: false,
  });

  // Get service worker version
  useEffect(() => {
    getVersion().then(version => {
      if (version) {
        setSwVersion(version);
      }
    });
  }, [getVersion]);

  if (!serverVersion) return null;

  const isDev = serverVersion.environment === 'development';
  
  return (
    <div 
      className="fixed bottom-2 left-2 text-xs text-gray-400 dark:text-gray-600 font-mono bg-white/50 dark:bg-gray-900/50 px-2 py-1 rounded backdrop-blur-sm"
      title={`Server: ${serverVersion.version} (${serverVersion.buildId})\nSW: ${swVersion?.version || 'N/A'} (${swVersion?.buildId || 'N/A'})\nEnvironment: ${serverVersion.environment}`}
      data-testid="version-indicator"
    >
      {isDev && <span className="text-orange-500 mr-1">[DEV]</span>}
      v{serverVersion.version}
    </div>
  );
}
