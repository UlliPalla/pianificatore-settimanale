const GH_TOKEN_STORAGE = 'planner_gh_actions_token_v1';
const GH_REPO_STORAGE = 'planner_gh_actions_repo_v1';
const DEFAULT_REPO = 'UlliPalla/pianificatore-settimanale';
const WORKFLOW_FILE = 'garmin-sync.yml';

export function getGarminSyncConfig() {
  return {
    token: localStorage.getItem(GH_TOKEN_STORAGE) || '',
    repo: localStorage.getItem(GH_REPO_STORAGE) || DEFAULT_REPO,
  };
}

export function saveGarminSyncConfig(token: string, repo?: string) {
  localStorage.setItem(GH_TOKEN_STORAGE, token.trim());
  if (repo && repo.trim()) {
    localStorage.setItem(GH_REPO_STORAGE, repo.trim());
  }
}

export function clearGarminSyncToken() {
  localStorage.removeItem(GH_TOKEN_STORAGE);
}

export async function triggerGarminSyncForDate(
  dateStr: string,
  withWorkouts = true
): Promise<{ ok: boolean; error?: string; needsToken?: boolean }> {
  const { token, repo } = getGarminSyncConfig();
  if (!token) {
    return { ok: false, needsToken: true, error: 'Token GitHub non configurato.' };
  }

  try {
    const url = `https://api.github.com/repos/${repo}/actions/workflows/${WORKFLOW_FILE}/dispatches`;
    const resp = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        ref: 'main',
        inputs: {
          date: dateStr,
          with_workouts: withWorkouts ? 'true' : 'false',
        },
      }),
    });

    if (resp.status === 204 || resp.ok) {
      return { ok: true };
    }

    if (resp.status === 401 || resp.status === 403) {
      return {
        ok: false,
        needsToken: true,
        error: 'Token GitHub non valido o senza permesso "Actions: Read and write".',
      };
    }

    const txt = await resp.text();
    return { ok: false, error: `Errore GitHub (${resp.status}): ${txt.slice(0, 140)}` };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Errore di rete durante la chiamata a GitHub.' };
  }
}
