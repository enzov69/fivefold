/** Messages shown in the banner at the top of the app. A more important notice is never hidden by a lesser one. */

export type NoticeLevel = 'info' | 'recovery' | 'error';

export interface Notice {
  level: NoticeLevel;
  text: string;
}

const RANK: Record<NoticeLevel, number> = { info: 0, recovery: 1, error: 2 };

/** The notice to show when `incoming` arrives while `current` is showing. */
export function mergeNotice(current: Notice | null, incoming: Notice): Notice {
  return current && RANK[current.level] > RANK[incoming.level] ? current : incoming;
}

export const NOTICES = {
  limitedStorage:
    'This browser is limiting storage (private browsing?). Fivefold will keep a single copy of your data, so export a backup regularly.',
  saveFailed: (reason: string) =>
    `Fivefold couldn't save your latest change (${reason}). Free up space on your iPhone, then reopen the app.`,
} as const;
