import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';

export type NotificationCategory = 'success' | 'error' | 'warning' | 'info';

export interface AppNotification {
  message: string;
  category: NotificationCategory;
}

export type NotificationHandler = (
  message: string | null,
  category?: NotificationCategory
) => void;

interface TopNotificationProps {
  message: string;
  category?: NotificationCategory;
  onClose: () => void;
  duration?: number;
}

const CATEGORY_STYLES = {
  success: {
    Icon: CheckCircle2,
    container: 'bg-emerald-50 text-emerald-950 border-emerald-200',
    icon: 'bg-emerald-100 text-emerald-700',
    close: 'text-emerald-700 hover:text-emerald-950',
  },
  error: {
    Icon: XCircle,
    container: 'bg-red-50 text-red-950 border-red-200',
    icon: 'bg-red-100 text-red-700',
    close: 'text-red-700 hover:text-red-950',
  },
  warning: {
    Icon: AlertTriangle,
    container: 'bg-amber-50 text-amber-950 border-amber-200',
    icon: 'bg-amber-100 text-amber-700',
    close: 'text-amber-700 hover:text-amber-950',
  },
  info: {
    Icon: Info,
    container: 'bg-sky-50 text-sky-950 border-sky-200',
    icon: 'bg-sky-100 text-sky-700',
    close: 'text-sky-700 hover:text-sky-950',
  },
} satisfies Record<NotificationCategory, {
  Icon: typeof Info;
  container: string;
  icon: string;
  close: string;
}>;

const TopNotification: React.FC<TopNotificationProps> = ({
  message,
  category = 'error',
  onClose,
  duration = 4000,
}) => {
  const [isVisible, setIsVisible] = useState(false);
  const { Icon, container, icon, close } = CATEGORY_STYLES[category];

  useEffect(() => {
    const showTimer = setTimeout(() => setIsVisible(true), 10);
    const hideTimer = setTimeout(() => {
      setIsVisible(false);
      setTimeout(onClose, 300);
    }, duration);

    return () => {
      clearTimeout(showTimer);
      clearTimeout(hideTimer);
    };
  }, [duration, onClose]);

  return (
    <div className="fixed top-4 left-3 right-3 sm:top-6 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 z-[99999] pointer-events-none flex flex-col items-center">
      <div
        className={`pointer-events-auto w-full sm:w-auto flex items-center gap-3 px-4 sm:px-5 py-3 rounded-xl shadow-2xl border transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${container} ${
          isVisible ? 'translate-y-0 opacity-100 scale-100' : '-translate-y-8 opacity-0 scale-95'
        }`}
      >
        <div className={`flex-shrink-0 p-1.5 rounded-full ${icon}`}>
          <Icon className="w-5 h-5" aria-hidden="true" />
        </div>

        <div className="flex-1 flex items-center justify-between gap-3">
          <p className="text-sm font-medium leading-5 break-words sm:whitespace-nowrap">
            {message}
          </p>

          <button
            onClick={() => setIsVisible(false)}
            className={`flex-shrink-0 flex items-center justify-center transition-colors ${close}`}
            title="Fermer"
            aria-label="Fermer la notification"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
  
};

export default TopNotification;
