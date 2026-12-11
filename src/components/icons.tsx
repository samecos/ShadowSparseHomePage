import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function base({ size = 16, ...props }: IconProps) {
  return {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.6,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
    ...props
  };
}

export function ArrowUpRight({ size = 15, ...props }: IconProps) {
  return (
    <svg {...base({ size, ...props })}>
      <path d="M7 17 17 7" />
      <path d="M8 7h9v9" />
    </svg>
  );
}

export function ArrowRight({ size = 15, ...props }: IconProps) {
  return (
    <svg {...base({ size, ...props })}>
      <path d="M5 12h14" />
      <path d="m13 6 6 6-6 6" />
    </svg>
  );
}

export function PlusIcon({ size = 16, ...props }: IconProps) {
  return (
    <svg {...base({ size, ...props })}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

export function CloseIcon({ size = 16, ...props }: IconProps) {
  return (
    <svg {...base({ size, ...props })}>
      <path d="M6 6 18 18M18 6 6 18" />
    </svg>
  );
}

export function MapPinIcon({ size = 16, ...props }: IconProps) {
  return (
    <svg {...base({ size, ...props })}>
      <path d="M12 21s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11Z" />
      <circle cx="12" cy="10" r="2.4" />
    </svg>
  );
}

export function TrashIcon({ size = 15, ...props }: IconProps) {
  return (
    <svg {...base({ size, ...props })}>
      <path d="M4 7h16M9 7V5h6v2M7 7l1 13h8l1-13" />
    </svg>
  );
}

export function UploadIcon({ size = 15, ...props }: IconProps) {
  return (
    <svg {...base({ size, ...props })}>
      <path d="M12 16V4" />
      <path d="m7 9 5-5 5 5" />
      <path d="M5 20h14" />
    </svg>
  );
}

export function MoveIcon({ size = 15, ...props }: IconProps) {
  return (
    <svg {...base({ size, ...props })}>
      <path d="M12 3v18M3 12h18" />
      <path d="m8 7 4-4 4 4M8 17l4 4 4-4M7 8 3 12l4 4M17 8l4 4-4-4" />
    </svg>
  );
}

export function SearchIcon({ size = 15, ...props }: IconProps) {
  return (
    <svg {...base({ size, ...props })}>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4 4" />
    </svg>
  );
}

export function CheckIcon({ size = 15, ...props }: IconProps) {
  return (
    <svg {...base({ size, ...props })}>
      <path d="m5 12.5 4.2 4L19 7" />
    </svg>
  );
}

export function SparkIcon({ size = 15, ...props }: IconProps) {
  return (
    <svg {...base({ size, ...props })}>
      <path d="m12 3 1.7 5.3L19 10l-5.3 1.7L12 17l-1.7-5.3L5 10l5.3-1.7Z" />
      <path d="m18.5 16 .8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8Z" />
    </svg>
  );
}

export function HeartIcon({ size = 15, filled = false, ...props }: IconProps & { filled?: boolean }) {
  return (
    <svg {...base({ size, ...props, fill: filled ? 'currentColor' : 'none' })}>
      <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
    </svg>
  );
}

export function InfoIcon({ size = 15, ...props }: IconProps) {
  return (
    <svg {...base({ size, ...props })}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5" />
      <path d="M12 8h.01" />
    </svg>
  );
}

export function ChevronLeftIcon({ size = 15, ...props }: IconProps) {
  return (
    <svg {...base({ size, ...props })}>
      <path d="m15 18-6-6 6-6" />
    </svg>
  );
}

export function ChevronRightIcon({ size = 15, ...props }: IconProps) {
  return (
    <svg {...base({ size, ...props })}>
      <path d="m9 18 6-6-6-6" />
    </svg>
  );
}

export function RestoreIcon({ size = 15, ...props }: IconProps) {
  return (
    <svg {...base({ size, ...props })}>
      <path d="M3 4v6h6" />
      <path d="M3.5 13a8.5 8.5 0 1 0 2-6.4L3 10" />
    </svg>
  );
}

export function PlayIcon({ size = 15, ...props }: IconProps) {
  return (
    <svg {...base({ size, ...props, fill: 'currentColor', stroke: 'none' })}>
      <path d="M7.5 5.2v13.6L19 12 7.5 5.2Z" />
    </svg>
  );
}

export function PauseIcon({ size = 15, ...props }: IconProps) {
  return (
    <svg {...base({ size, ...props, fill: 'currentColor', stroke: 'none' })}>
      <rect x="6.5" y="5" width="3.8" height="14" rx="1" />
      <rect x="13.7" y="5" width="3.8" height="14" rx="1" />
    </svg>
  );
}

export function SkipBackIcon({ size = 14, ...props }: IconProps) {
  return (
    <svg {...base({ size, ...props, fill: 'currentColor', stroke: 'none' })}>
      <rect x="5.5" y="5.5" width="2.3" height="13" rx="0.8" />
      <path d="M18.5 5.8v12.4L9 12l9.5-6.2Z" />
    </svg>
  );
}

export function SkipForwardIcon({ size = 14, ...props }: IconProps) {
  return (
    <svg {...base({ size, ...props, fill: 'currentColor', stroke: 'none' })}>
      <rect x="16.2" y="5.5" width="2.3" height="13" rx="0.8" />
      <path d="M5.5 5.8v12.4L15 12 5.5 5.8Z" />
    </svg>
  );
}

export function HomeIcon({ size = 15, ...props }: IconProps) {
  return (
    <svg {...base({ size, ...props })}>
      <path d="m3.5 10.5 8.5-7 8.5 7" />
      <path d="M6 9.5V20h12V9.5" />
      <path d="M10 20v-5.5h4V20" />
    </svg>
  );
}

export function MinusIcon({ size = 15, ...props }: IconProps) {
  return (
    <svg {...base({ size, ...props })}>
      <path d="M5 12h14" />
    </svg>
  );
}

export function CopyIcon({ size = 13, ...props }: IconProps) {
  return (
    <svg {...base({ size, ...props })}>
      <rect x="9" y="9" width="10" height="10" rx="1.5" />
      <path d="M5 15V6.5A1.5 1.5 0 0 1 6.5 5H15" />
    </svg>
  );
}

export function EditIcon({ size = 14, ...props }: IconProps) {
  return (
    <svg {...base({ size, ...props })}>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  );
}

export function EyeIcon({ size = 14, ...props }: IconProps) {
  return (
    <svg {...base({ size, ...props })}>
      <path d="M2 12s3.8-6.5 10-6.5S22 12 22 12s-3.8 6.5-10 6.5S2 12 2 12Z" />
      <circle cx="12" cy="12" r="2.7" />
    </svg>
  );
}

export function CameraViewIcon({ size = 14, ...props }: IconProps) {
  return (
    <svg {...base({ size, ...props })}>
      <path d="M4 8.5A2 2 0 0 1 6 6.5h2.2l1.3-2h5l1.3 2H18a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8Z" />
      <circle cx="12" cy="12.5" r="3" />
    </svg>
  );
}
