import { cn } from '../../lib/utils';

interface BadgeProps {
  variant?: 'default' | 'success' | 'warning' | 'danger' | 'info' | 'custom';
  color?: string;
  className?: string;
  children: React.ReactNode;
}

const variants = {
  default: 'bg-gray-100 text-gray-700',
  success: 'bg-green-100 text-green-700',
  warning: 'bg-yellow-100 text-yellow-800',
  danger:  'bg-red-100 text-red-700',
  info:    'bg-blue-100 text-blue-700',
  custom:  '',
};

export function Badge({ variant = 'default', color, className, children }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium',
        variants[variant],
        className,
      )}
      style={color ? { backgroundColor: color + '20', color } : undefined}
    >
      {children}
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, 'success' | 'warning' | 'danger' | 'default'> = {
    OPEN:     'success',
    RESOLVED: 'default',
    PENDING:  'warning',
    SPAM:     'danger',
  };
  return <Badge variant={map[status] ?? 'default'}>{status.toLowerCase()}</Badge>;
}
