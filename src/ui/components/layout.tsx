/** Page structure: top bars, cards, section titles, list rows and banners. */

import type { ComponentChildren } from 'preact';
import { useNav } from '../../app/context';
import { Icon, type IconName } from './Icon';

export function TopBar({ title, left, right }: { title: string; left?: ComponentChildren; right?: ComponentChildren }) {
  return (
    <header class="topbar">
      <div class="topbar-side">{left}</div>
      <h1>{title}</h1>
      <div class="topbar-side end">{right}</div>
    </header>
  );
}

export function BackButton({ label = 'Back', onClick }: { label?: string; onClick?: () => void }) {
  const nav = useNav();
  return (
    <button type="button" class="btn text back" onClick={onClick ?? nav.pop}>
      <Icon name="back" /> {label}
    </button>
  );
}

/** A screen pushed over the tabs, with a back button. */
export function SubScreen({ title, right, children }: { title: string; right?: ComponentChildren; children: ComponentChildren }) {
  return (
    <>
      <TopBar title={title} left={<BackButton />} right={right} />
      <div class="screen-body">{children}</div>
    </>
  );
}

export function PageTitle({ children }: { children: ComponentChildren }) {
  return <h1 class="large-title">{children}</h1>;
}

export function Card({ children, class: cls }: { children: ComponentChildren; class?: string }) {
  return <div class={cls ? `card ${cls}` : 'card'}>{children}</div>;
}

/** A section heading, optionally with a small action on the right (e.g. Edit). */
/** A section heading. An action button sits beside the heading, not inside it, so the heading reads cleanly. */
export function SectionTitle({ children, action }: { children: ComponentChildren; action?: ComponentChildren }) {
  if (!action) return <h2 class="section-title">{children}</h2>;
  return (
    <div class="section-title">
      <h2 class="section-heading grow">{children}</h2>
      {action}
    </div>
  );
}

export function SectionAction({
  children,
  onClick,
  danger,
  label,
}: {
  children: ComponentChildren;
  onClick: () => void;
  danger?: boolean;
  /** A fuller name for screen readers when the visible text is short ("Delete Workout B"). */
  label?: string;
}) {
  return (
    <button type="button" class={danger ? 'section-action danger' : 'section-action'} aria-label={label} onClick={onClick}>
      {children}
    </button>
  );
}

export function Footnote({ children, class: cls }: { children: ComponentChildren; class?: string }) {
  return <p class={cls ? `footnote ${cls}` : 'footnote'}>{children}</p>;
}

/** A row that opens another screen. */
export function LinkRow({
  label,
  detail,
  sub,
  icon,
  onClick,
}: {
  label: ComponentChildren;
  detail?: ComponentChildren;
  sub?: ComponentChildren;
  icon?: IconName;
  onClick: () => void;
}) {
  return (
    <button type="button" class="row link" onClick={onClick}>
      {icon && <Icon name={icon} size={18} />}
      <span class="grow">
        {label}
        {sub && <span class="row-sub">{sub}</span>}
      </span>
      {detail !== undefined && <span class="value small">{detail}</span>}
    </button>
  );
}

/** A row that does something right here (styled as an action, not navigation). */
export function ActionRow({
  label,
  detail,
  icon,
  danger,
  disabled,
  onClick,
}: {
  label: ComponentChildren;
  detail?: ComponentChildren;
  icon?: IconName;
  danger?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" class={danger ? 'row danger' : 'row accent'} disabled={disabled} onClick={onClick}>
      {icon && <Icon name={icon} size={18} />}
      <span class="grow">{label}</span>
      {detail !== undefined && <span class="value small">{detail}</span>}
    </button>
  );
}

/** A plain label/value row. */
export function InfoRow({ label, value }: { label: ComponentChildren; value: ComponentChildren }) {
  return (
    <div class="row">
      <span class="grow">{label}</span>
      <span class="value">{value}</span>
    </div>
  );
}

/** A full-width tappable notice. */
export function BannerButton({
  children,
  onClick,
  tone = 'info',
}: {
  children: ComponentChildren;
  onClick: () => void;
  tone?: 'info' | 'warn';
}) {
  return (
    <button type="button" class={`banner ${tone}`} onClick={onClick}>
      <span class="grow">{children}</span>
      <span aria-hidden="true">›</span>
    </button>
  );
}

export function Banner({
  children,
  tone = 'info',
  onDismiss,
}: {
  children: ComponentChildren;
  tone?: 'info' | 'warn';
  onDismiss?: () => void;
}) {
  return (
    <div class={`banner ${tone}`} role="alert">
      <span class="grow">{children}</span>
      {onDismiss && (
        <button type="button" class="icon-btn muted" aria-label="Dismiss" onClick={onDismiss}>
          <Icon name="close" size={18} />
        </button>
      )}
    </div>
  );
}

export function Empty({ icon, children }: { icon?: IconName; children: ComponentChildren }) {
  return (
    <div class="empty">
      {icon && <Icon name={icon} size={44} />}
      <p>{children}</p>
    </div>
  );
}
