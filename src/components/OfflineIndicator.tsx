import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-16 z-50 flex items-center gap-2 rounded-md border border-[#3E3422] bg-[#1E1C18] px-3 py-1.5 text-xs font-medium text-[#F5C563] shadow-xl">
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>Offline Desktop Mode — Projects save locally</span>
    </div>
  );
};
