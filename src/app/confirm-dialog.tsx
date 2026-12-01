"use client";

import { useEffect, useId, useRef } from "react";

// A modal that asks before something is posted publicly. It uses the browser's
// <dialog>, so focus stays inside it and Escape counts as "go back". Focus
// starts on "go back", so a stray Enter never posts anything.
export function ConfirmDialog({ open, title, confirmLabel, cancelLabel, onConfirm, onCancel, children }: {
  open: boolean; title: string; confirmLabel: string; cancelLabel: string;
  onConfirm: () => void; onCancel: () => void; children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return <dialog ref={ref} aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); onCancel(); }}
    className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl bg-white p-6 text-stone-900 shadow-xl backdrop:bg-stone-900/60 sm:p-8">
    <h2 id={titleId} className="text-2xl font-semibold tracking-tight">{title}</h2>
    <div className="mt-4 space-y-4 leading-relaxed text-stone-600">{children}</div>
    <div className="mt-8 flex flex-wrap items-center gap-4">
      <button type="button" onClick={onConfirm} className="rounded-full bg-stone-900 px-6 py-3 font-medium text-white">{confirmLabel}</button>
      <button type="button" autoFocus onClick={onCancel} className="text-sm font-medium text-stone-600 underline underline-offset-4">{cancelLabel}</button>
    </div>
  </dialog>;
}
