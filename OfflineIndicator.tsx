import {WifiOff} from 'lucide-react';
import React from 'react';
import {useOnlineStatus} from './useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-3 right-3 z-50 flex items-center gap-2 rounded-full bg-[#F59E0B] border-2 border-white px-3 py-1.5 text-xs font-extrabold text-[#432818] shadow-lg pointer-events-none">
      <WifiOff size={14} className="shrink-0" />
      <span>Offline Mode — Playing with cached studio assets</span>
    </div>
  );
};
