/**
 * A light haptic tick. iPhones don't support navigator.vibrate, but Safari gives a haptic
 * when a native switch control is toggled, so a hidden one is toggled instead.
 */

import { isIOS } from './env';

let switchLabel: HTMLLabelElement | null = null;

function hiddenSwitch(): HTMLLabelElement {
  if (switchLabel) return switchLabel;
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.setAttribute('switch', '');
  input.id = 'ff-haptic';
  input.hidden = true;
  const label = document.createElement('label');
  label.htmlFor = input.id;
  label.hidden = true;
  label.setAttribute('aria-hidden', 'true');
  document.body.append(input, label);
  switchLabel = label;
  return label;
}

export function haptic(): void {
  try {
    if (typeof navigator.vibrate === 'function' && navigator.vibrate(10)) return;
    if (isIOS()) hiddenSwitch().click();
  } catch {
    // Haptics are a nicety.
  }
}
