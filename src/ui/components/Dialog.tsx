/**
 * In-app dialogs (confirm, alert, number entry) in the app's own style, instead of the
 * browser's. While one is open, everything behind it is inert.
 */

import { type ComponentChildren, createContext } from 'preact';
import { useContext, useMemo, useState } from 'preact/hooks';
import { parseNumber } from '../../lib/numbers';

export interface DialogOptions {
  title: string;
  message?: string;
  confirm?: string;
  /** null hides the cancel button. */
  cancel?: string | null;
  destructive?: boolean;
}

export interface NumberDialogOptions extends DialogOptions {
  label: string;
  initial?: string;
  /** Returns an error to show, or null when the value is acceptable. */
  check?: (value: number) => string | null;
}

type Request =
  | { kind: 'confirm'; options: DialogOptions; resolve: (ok: boolean) => void }
  | { kind: 'number'; options: NumberDialogOptions; resolve: (value: number | null) => void };

interface DialogApi {
  confirm: (o: DialogOptions) => Promise<boolean>;
  alert: (title: string, message?: string) => Promise<void>;
  askNumber: (o: NumberDialogOptions) => Promise<number | null>;
}

const DialogContext = createContext<DialogApi | null>(null);

export function useDialog(): DialogApi {
  const api = useContext(DialogContext);
  if (!api) throw new Error('useDialog must be used inside DialogHost');
  return api;
}

export function DialogHost({ children }: { children: ComponentChildren }) {
  const [request, setRequest] = useState<Request | null>(null);
  const api = useMemo<DialogApi>(
    () => ({
      confirm: (options) => new Promise((resolve) => setRequest({ kind: 'confirm', options, resolve })),
      alert: (title, message) =>
        new Promise((resolve) =>
          setRequest({ kind: 'confirm', options: { title, message, confirm: 'OK', cancel: null }, resolve: () => resolve() }),
        ),
      askNumber: (options) => new Promise((resolve) => setRequest({ kind: 'number', options, resolve })),
    }),
    [],
  );

  const close = () => setRequest(null);

  return (
    <DialogContext.Provider value={api}>
      <div class="layer" inert={request !== null}>
        {children}
      </div>
      {request?.kind === 'confirm' && (
        <ConfirmDialog
          options={request.options}
          onDone={(ok) => {
            request.resolve(ok);
            close();
          }}
        />
      )}
      {request?.kind === 'number' && (
        <NumberDialog
          options={request.options}
          onDone={(value) => {
            request.resolve(value);
            close();
          }}
        />
      )}
    </DialogContext.Provider>
  );
}

function Frame({
  title,
  cancellable,
  onCancel,
  children,
}: {
  title: string;
  cancellable: boolean;
  onCancel: () => void;
  children: ComponentChildren;
}) {
  return (
    <div
      class="backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget && cancellable) onCancel();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && cancellable) onCancel();
      }}
    >
      <div class="dialog" role="alertdialog" aria-modal="true" aria-labelledby="dialog-title">
        <h2 id="dialog-title">{title}</h2>
        {children}
      </div>
    </div>
  );
}

function Actions({
  options,
  disabled,
  focusButton = true,
  onConfirm,
  onCancel,
}: {
  options: DialogOptions;
  disabled?: boolean;
  /** Move focus to the safe choice (cancel, or OK when it's the only one). */
  focusButton?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div class="dialog-actions">
      <button
        type="button"
        class={`btn block ${options.destructive ? 'danger' : 'primary'}`}
        onClick={onConfirm}
        disabled={disabled}
        autoFocus={focusButton && options.cancel === null}
      >
        {options.confirm ?? 'OK'}
      </button>
      {options.cancel !== null && (
        <button type="button" class="btn block" onClick={onCancel} autoFocus={focusButton}>
          {options.cancel ?? 'Cancel'}
        </button>
      )}
    </div>
  );
}

function ConfirmDialog({ options, onDone }: { options: DialogOptions; onDone: (ok: boolean) => void }) {
  const cancellable = options.cancel !== null;
  return (
    <Frame title={options.title} cancellable={cancellable} onCancel={() => onDone(false)}>
      {options.message && <p class="dialog-message">{options.message}</p>}
      <Actions options={options} onConfirm={() => onDone(true)} onCancel={() => onDone(false)} />
    </Frame>
  );
}

function NumberDialog({ options, onDone }: { options: NumberDialogOptions; onDone: (value: number | null) => void }) {
  const [text, setText] = useState(options.initial ?? '');
  const [touched, setTouched] = useState(false);
  const value = parseNumber(text);
  const error = value === null ? (text.trim() ? 'Enter a number.' : null) : (options.check?.(value) ?? null);
  const submit = () => {
    setTouched(true);
    if (value !== null && !error) onDone(value);
  };
  return (
    <Frame title={options.title} cancellable onCancel={() => onDone(null)}>
      {options.message && <p class="dialog-message">{options.message}</p>}
      <label class="dialog-field">
        <span>{options.label}</span>
        <input
          class="field wide"
          inputMode="decimal"
          enterKeyHint="done"
          autoFocus
          value={text}
          aria-invalid={touched && error !== null}
          aria-describedby={error ? 'dialog-error' : undefined}
          onInput={(e) => setText(e.currentTarget.value)}
          onBlur={() => setTouched(true)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') submit();
          }}
        />
      </label>
      {touched && error && (
        <p class="field-error" id="dialog-error" role="alert">
          {error}
        </p>
      )}
      <Actions
        options={{ ...options, cancel: options.cancel ?? 'Cancel' }}
        disabled={value === null}
        focusButton={false}
        onConfirm={submit}
        onCancel={() => onDone(null)}
      />
    </Frame>
  );
}
