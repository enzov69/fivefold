import { render } from 'preact';
import './styles/index.css';
import { App } from './app/App';
import { serviceWorkerUpdates } from './app/serviceWorker';
import { Repository } from './data/repository';
import { Store } from './state/store';

const STORAGE_FAILED = 'If you are in Private Browsing, open Fivefold in a normal Safari window or from the Home Screen.';

async function start(root: HTMLElement): Promise<void> {
  try {
    const repository = new Repository();
    const store = await Store.open(repository);
    void repository.requestPersistence();
    root.textContent = '';
    render(<App store={store} updates={serviceWorkerUpdates(import.meta.env.PROD)} />, root);
  } catch (err) {
    const p = document.createElement('p');
    p.className = 'empty';
    p.textContent = `Fivefold couldn't open its storage (${err instanceof Error ? err.message : 'unknown error'}). ${STORAGE_FAILED}`;
    root.replaceChildren(p);
  }
}

const root = document.getElementById('app');
if (root) void start(root);
