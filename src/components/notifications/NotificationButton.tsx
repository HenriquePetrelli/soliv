import React from 'react';
import { Button } from '@/components/ui/button';
import { Bell } from 'lucide-react';
import { useNotifications } from '@/hooks/useNotifications';
import { useNavigate, useLocation } from 'react-router-dom';

export const NotificationButton: React.FC = () => {
  const { unreadCount } = useNotifications();
  const navigate = useNavigate();
  const location = useLocation();
  const isActive = location.pathname === '/notifications';

  const handleClick = () => {
    navigate('/notifications');
  };

  return (
    <Button
      variant="ghost"
      className={`relative h-10 w-10 rounded-full p-0 transition-colors ${
        isActive
          ? 'bg-primary text-primary-foreground hover:bg-primary-hover hover:text-primary-foreground'
          : 'bg-primary/10 text-primary hover:bg-primary/20 hover:text-primary'
      }`}
      onClick={handleClick}
      aria-label={unreadCount > 0 ? `Notificações, ${unreadCount} não lidas` : 'Notificações'}
    >
      <Bell className="!h-5 !w-5" fill={isActive ? 'currentColor' : 'none'} />
      {unreadCount > 0 && (
        <span
          aria-hidden="true"
          className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-destructive px-1 text-[11px] font-semibold leading-none text-destructive-foreground ring-2 ring-card"
        >
          {unreadCount > 99 ? '99+' : unreadCount}
        </span>
      )}
    </Button>
  );
};
