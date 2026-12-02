import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn, getInitials } from '@/lib/utils';

export function UserAvatar({ profile, user, className, fallbackClassName }) {
  const displayName =
    profile?.full_name?.trim() ||
    user?.user_metadata?.full_name ||
    user?.email ||
    'User';
  const avatarUrl = profile?.avatar_url || user?.user_metadata?.avatar_url || '';

  return (
    <Avatar className={cn('h-8 w-8', className)}>
      {avatarUrl ? <AvatarImage src={avatarUrl} alt={displayName} /> : null}
      <AvatarFallback className={fallbackClassName}>
        {getInitials(displayName, 'U')}
      </AvatarFallback>
    </Avatar>
  );
}
