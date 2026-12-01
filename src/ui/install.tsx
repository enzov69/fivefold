import { Icon } from './components';

/** Shown in a browser tab (not the Home Screen app) to explain how to install. */
export function InstallGuide({ onClose, ios }: { onClose: () => void; ios: boolean }) {
  return (
    <div class="screen modal" style={{ zIndex: 40 }} role="dialog" aria-modal="true" aria-labelledby="install-title">
      <div class="screen-body" style={{ paddingTop: 'calc(var(--safe-top) + 28px)' }}>
        <img src="./icons/icon-192.png" alt="" width={72} height={72} style={{ borderRadius: '16px' }} />
        <h1 class="large-title" id="install-title">Install Fivefold</h1>
        <p class="muted">
          Fivefold is a web app you keep on your Home Screen. It then opens full screen, works offline in the gym and keeps
          your log on this iPhone.
        </p>
        {ios ? (
          <ol class="install-steps">
            <li>Tap the <strong>Share</strong> button <ShareGlyph /> in Safari's toolbar (on newer iPhones, tap <strong>⋯</strong> first).</li>
            <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
            <li>Make sure <strong>Open as Web App</strong> is on, then tap <strong>Add</strong>.</li>
            <li>Open Fivefold from your Home Screen and log your workouts there.</li>
          </ol>
        ) : (
          <ol class="install-steps">
            <li>On your iPhone, open this page in <strong>Safari</strong>.</li>
            <li>Tap <strong>Share</strong>, then <strong>Add to Home Screen</strong>.</li>
          </ol>
        )}
        <div class="banner warn" style={{ marginTop: '16px' }}>
          <span class="grow">
            <strong>Use the Home Screen app, not this tab.</strong> iPhone keeps their data separately, so workouts logged here
            won't appear in the installed app. Deleting the Home Screen icon also deletes its data, so export a backup from
            Settings now and then.
          </span>
        </div>
        <button class="btn primary block" style={{ marginTop: '8px' }} onClick={onClose}>Got it</button>
        <button class="btn text block muted" style={{ marginTop: '4px' }} onClick={onClose}>
          <Icon name="close" size={16} /> Continue in the browser
        </button>
      </div>
    </div>
  );
}

function ShareGlyph() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"
      stroke-linecap="round" stroke-linejoin="round" aria-label="Share icon" role="img" style={{ verticalAlign: '-3px' }}>
      <path d="M12 15V3M8 7l4-4 4 4M6 11H5v10h14V11h-1" />
    </svg>
  );
}
