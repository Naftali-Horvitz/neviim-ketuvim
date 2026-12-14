import { useEffect, useRef, type ReactNode } from 'react';

type SheetProps = { open: boolean; onClose: () => void; label: string; children: ReactNode };

/** A native modal dialog: a bottom sheet on mobile, centered on wide screens. */
export function Sheet({ open, onClose, label, children }: SheetProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-label={label}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="sheet__body">
        <span className="sheet__handle" />
        {children}
      </div>
    </dialog>
  );
}
