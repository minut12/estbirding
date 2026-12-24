// src/features/finds/BackButton.tsx
import { ArrowLeft } from 'lucide-react';

export function BackButton({ onClick, overPhoto = false }: { onClick: () => void; overPhoto?: boolean }) {
  return (
    <button
      type="button"
      aria-label="Tagasi"
      onClick={onClick}
      className={overPhoto
        ? 'grid h-11 w-11 place-items-center rounded-full bg-[rgba(20,35,27,.78)] text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white'
        : '-ml-2.5 grid h-11 w-11 place-items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary'}
    >
      <ArrowLeft className="h-[22px] w-[22px]" aria-hidden="true" />
    </button>
  );
}
