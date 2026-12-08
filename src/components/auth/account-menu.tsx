"use client";

import { useEffect, useRef, useState } from "react";

/**
 * The account links: in a row on wide screens, behind a "Menu" button on
 * narrow ones, where the header has no room for them.
 */
export function AccountMenu({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls="account-menu"
        onClick={() => setOpen(!open)}
        className="rounded-md border border-border px-2 py-1 md:hidden"
      >
        Menu
      </button>
      <div
        id="account-menu"
        // Above BadgeToast (z-50), which can cover the same area on phones.
        // Following a link keeps the header mounted, so close it here.
        onClick={() => setOpen(false)}
        className={`flex gap-3 max-md:absolute max-md:top-full max-md:right-0 max-md:z-60 max-md:mt-2 max-md:flex-col max-md:rounded-lg max-md:border max-md:border-border max-md:bg-surface max-md:p-4 max-md:shadow-lg md:items-center ${open ? "" : "max-md:hidden"}`}
      >
        {children}
      </div>
    </div>
  );
}
