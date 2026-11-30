import React, { useEffect, useState } from 'react';

export type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

interface UserAvatarProps {
  name: string;
  photoUrl?: string;
  size?: AvatarSize;
  accentFallback?: boolean;
  showOnlineDot?: boolean;
  online?: boolean;
  dotBorderClass?: string;
  className?: string;
}

const SIZE_CLASSES: Record<AvatarSize, string> = {
  xs: 'w-7 h-7 text-[11px]',
  sm: 'w-9 h-9 text-xs',
  md: 'w-11 h-11 text-sm',
  lg: 'w-12 h-12 text-lg',
  xl: 'w-16 h-16 text-xl',
};

const DOT_CLASSES: Record<AvatarSize, string> = {
  xs: 'w-2 h-2 -bottom-0.5 -right-0.5',
  sm: 'w-2.5 h-2.5 -bottom-0.5 -right-0.5',
  md: 'w-2.5 h-2.5 -bottom-0.5 -right-0.5',
  lg: 'w-3 h-3 -bottom-0.5 -right-0.5',
  xl: 'w-3.5 h-3.5 bottom-0 right-0',
};

export const UserAvatar: React.FC<UserAvatarProps> = ({
  name,
  photoUrl,
  size = 'md',
  accentFallback = false,
  showOnlineDot = false,
  online = false,
  dotBorderClass = 'border-[#14151E]',
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [photoUrl]);

  const cleanPhoto = photoUrl?.trim() || '';
  const showImage = Boolean(cleanPhoto) && !imgFailed;
  const initial = (name.trim().charAt(0) || '?').toUpperCase();

  return (
    <div
      className={`relative rounded-full shrink-0 flex items-center justify-center font-semibold text-white select-none ${
        SIZE_CLASSES[size]
      } ${
        accentFallback
          ? 'bg-[#6366F1]/20 border border-[#6366F1]/40'
          : 'bg-[#26293B] border border-white/10'
      } ${className}`}
    >
      {showImage ? (
        <img
          src={cleanPhoto}
          alt={`Foto profil ${name}`}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full rounded-full object-cover"
        />
      ) : (
        <span aria-hidden="true">{initial}</span>
      )}

      {showOnlineDot && (
        <span
          aria-hidden="true"
          className={`rounded-full absolute border-2 ${DOT_CLASSES[size]} ${dotBorderClass} ${
            online ? 'bg-[#10B981]' : 'bg-[#64748B]'
          }`}
        />
      )}
    </div>
  );
};
