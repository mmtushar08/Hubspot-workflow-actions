'use client';

import { Bell, Search } from 'lucide-react';
import { Avatar } from '../ui/Avatar';
import { useAppStore } from '../../stores/app.store';

interface HeaderProps {
  title: string;
  actions?: React.ReactNode;
}

export function Header({ title, actions }: HeaderProps) {
  const currentUser = useAppStore((s) => s.currentUser);

  return (
    <header className="h-14 bg-white border-b border-gray-200 flex items-center px-6 gap-4 flex-shrink-0">
      <h1 className="text-lg font-semibold text-gray-900 flex-1">{title}</h1>

      {actions && <div className="flex items-center gap-2">{actions}</div>}

      <div className="flex items-center gap-3 ml-auto">
        <button className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-md transition-colors">
          <Bell className="w-5 h-5" />
        </button>
        {currentUser && (
          <Avatar name={currentUser.name} imageUrl={currentUser.avatarUrl} size="sm" />
        )}
      </div>
    </header>
  );
}
