import { Icon } from '../../components/Icon';

/**
 * Shown in a browser tab (not the Home Screen app) to explain how to install.
 * "Got it" hides it for good; "Remind me later" only for now, so it shows again on the next visit.
 */
export function InstallGuide({ onClose, ios }: { onClose: (remember: boolean) => void; ios: boolean }) {
  return (
    <div class="screen modal layer-install" role="dialog" aria-modal="true" aria-labelledby="install-title">
      <div class="screen-body install-body">
        <img class="app-icon" src="./icons/icon-192.png" alt="" width={72} height={72} />
        <h1 class="large-title" id="install-title">
          Install Fivefold
        </h1>
        <p class="muted">
          Fivefold is a web app you keep on your Home Screen. It then opens full screen, works offline in the gym and keeps your
          log on this iPhone.
        </p>
        {ios ? (
          <ol class="install-steps">
            <li>
              Tap the <strong>Share</strong> button <Icon name="share" size={18} label="Share icon" class="inline-icon" /> in
              Safari's toolbar (on newer iPhones, tap <strong>⋯</strong> first).
            </li>
            <li>
              Scroll down and tap <strong>Add to Home Screen</strong>.
            </li>
            <li>
              Make sure <strong>Open as Web App</strong> is on, then tap <strong>Add</strong>.
            </li>
            <li>Open Fivefold from your Home Screen and log your workouts there.</li>
          </ol>
        ) : (
          <ol class="install-steps">
            <li>
              On your iPhone, open this page in <strong>Safari</strong>.
            </li>
            <li>
              Tap <strong>Share</strong>, then <strong>Add to Home Screen</strong>.
            </li>
          </ol>
        )}
        <div class="banner warn">
          <span class="grow">
            <strong>Use the Home Screen app, not this tab.</strong> iPhone keeps their data separately, so workouts logged here
            won't appear in the installed app. Deleting the Home Screen icon also deletes its data, so export a backup from
            Settings now and then.
          </span>
        </div>
      </div>
      <div class="install-footer">
        <button type="button" class="btn primary block" onClick={() => onClose(true)}>
          Got it
        </button>
        <button type="button" class="btn text block muted" onClick={() => onClose(false)}>
          Remind me later
        </button>
      </div>
    </div>
  );
}
