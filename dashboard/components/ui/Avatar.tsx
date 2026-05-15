import { cn, getInitials } from '../../lib/utils';

interface AvatarProps {
  name: string;
  imageUrl?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
  indicator?: 'online' | 'offline' | 'busy';
}

const sizes = {
  xs: 'w-6 h-6 text-xs',
  sm: 'w-8 h-8 text-sm',
  md: 'w-10 h-10 text-sm',
  lg: 'w-12 h-12 text-base',
};

const indicatorSizes = {
  xs: 'w-1.5 h-1.5',
  sm: 'w-2 h-2',
  md: 'w-2.5 h-2.5',
  lg: 'w-3 h-3',
};

const indicatorColors = {
  online:  'bg-green-500',
  offline: 'bg-gray-400',
  busy:    'bg-yellow-500',
};

export function Avatar({ name, imageUrl, size = 'md', className, indicator }: AvatarProps) {
  return (
    <div className={cn('relative flex-shrink-0', className)}>
      {imageUrl ? (
        <img
          src={imageUrl}
          alt={name}
          className={cn('rounded-full object-cover', sizes[size])}
        />
      ) : (
        <div
          className={cn(
            'rounded-full flex items-center justify-center font-semibold bg-brand-100 text-brand-700',
            sizes[size],
          )}
        >
          {getInitials(name)}
        </div>
      )}
      {indicator && (
        <span
          className={cn(
            'absolute bottom-0 right-0 block rounded-full ring-2 ring-white',
            indicatorSizes[size],
            indicatorColors[indicator],
          )}
        />
      )}
    </div>
  );
}
