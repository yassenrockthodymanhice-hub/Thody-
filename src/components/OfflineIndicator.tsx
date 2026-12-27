import React, { useEffect, useRef, useState } from 'react';
import { WifiOff, Wifi } from 'lucide-react';

export const OfflineIndicator: React.FC = () => {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [showReconnected, setShowReconnected] = useState<boolean>(false);
  const reconnectTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      setShowReconnected(true);
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      reconnectTimerRef.current = window.setTimeout(() => {
        setShowReconnected(false);
        reconnectTimerRef.current = null;
      }, 3000);
    };

    const handleOffline = () => {
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      setIsOnline(false);
      setShowReconnected(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
      }
    };
  }, []);

  if (isOnline && !showReconnected) return null;

  return (
    <div
      className="fixed bottom-3 left-1/2 -translate-x-1/2 z-50 pointer-events-none select-none max-w-[calc(100vw-1.5rem)]"
      role="status"
      aria-live="polite"
    >
      {!isOnline ? (
        <div className="flex items-center gap-2 rounded-full bg-amber-500/95 backdrop-blur-md px-3.5 py-1.5 text-[11px] sm:text-xs font-mono font-semibold text-slate-950 shadow-xl border border-amber-300 whitespace-nowrap">
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <span>Modo Offline · Cache local ativo</span>
        </div>
      ) : (
        <div className="flex items-center gap-2 rounded-full bg-emerald-500/95 backdrop-blur-md px-3.5 py-1.5 text-[11px] sm:text-xs font-mono font-semibold text-slate-950 shadow-xl border border-emerald-300 whitespace-nowrap">
          <Wifi className="w-3.5 h-3.5 shrink-0" />
          <span>Ligação restabelecida</span>
        </div>
      )}
    </div>
  );
};
