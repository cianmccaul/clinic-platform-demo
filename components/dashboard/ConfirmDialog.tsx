"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";

/**
 * An on-page "are you sure?", in place of window.confirm (which some browsers, Claude's built-in
 * one included, cancel silently, so the button seemed to do nothing). A native modal <dialog>:
 * the browser makes the page inert, keeps focus inside, closes on Esc and puts focus back.
 *
 *   const [confirm, confirmDialog] = useConfirm();
 *   if (!(await confirm({ title: "Send?", message: "…", confirmLabel: "Send" }))) return;
 *   …render {confirmDialog} once.
 */
export type ConfirmOptions = { title: string; message: string; confirmLabel: string; cancelLabel?: string };

export function useConfirm(): [(o: ConfirmOptions) => Promise<boolean>, React.ReactNode] {
  const ref = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const resolver = useRef<((yes: boolean) => void) | null>(null);
  const [opts, setOpts] = useState<ConfirmOptions | null>(null);
  const titleId = useId();
  const messageId = useId();

  useEffect(() => {
    const d = ref.current;
    if (!opts || !d || d.open) return;
    d.showModal();
    // The safe choice gets focus (React's autoFocus runs before the dialog opens, so do it here).
    cancelRef.current?.focus();
  }, [opts]);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    const onClose = () => {
      // Esc sets no value; reset so an earlier answer can't leak into the next one.
      const yes = d.returnValue === "confirm";
      d.returnValue = "";
      resolver.current?.(yes);
      resolver.current = null;
      setOpts(null);
    };
    d.addEventListener("close", onClose);
    return () => d.removeEventListener("close", onClose);
  }, []);

  const confirm = useCallback((o: ConfirmOptions) => {
    resolver.current?.(false); // a second ask replaces the first
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
      setOpts(o);
    });
  }, []);

  const dialog = (
    <dialog ref={ref} className="confirm-dialog" aria-labelledby={titleId} aria-describedby={messageId}>
      {opts && (
        <>
          <h1 id={titleId} className="confirm-dialog-title">
            {opts.title}
          </h1>
          <p id={messageId}>{opts.message}</p>
          <form method="dialog" className="actions confirm-dialog-actions">
            <button ref={cancelRef} className="btn btn-secondary" value="cancel">
              {opts.cancelLabel ?? "Cancel"}
            </button>
            <button className="btn btn-primary" value="confirm">
              {opts.confirmLabel}
            </button>
          </form>
        </>
      )}
    </dialog>
  );
  return [confirm, dialog];
}
