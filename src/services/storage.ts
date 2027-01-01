import type { Project } from '../types/buildsignal';

const PROJECTS_KEY = 'buildsignal_projects_v1';
const SETTINGS_KEY = 'buildsignal_settings_v1';

export interface AppSettings {
  aiConsentGranted: boolean;
  preferDemoMode: boolean;
  activeProjectId: string | null;
}

const DEFAULT_SETTINGS: AppSettings = {
  aiConsentGranted: true,
  preferDemoMode: false,
  activeProjectId: null,
};

export function isDemoProject(p: Partial<Project> | null | undefined): boolean {
  if (!p) return false;
  if (p.isDemo === true) return true;
  const id = p.id || '';
  if (
    id === 'proj-ecommerce-demo' ||
    id === 'proj-medical-demo' ||
    id === 'proj-education-demo' ||
    id === 'proj-transit-demo' ||
    id === 'proj-delivery-demo' ||
    id === 'proj-chaiconnect-demo' ||
    id.endsWith('-demo')
  ) {
    return true;
  }
  return false;
}

export function loadProjects(): Project[] {
  try {
    const raw = localStorage.getItem(PROJECTS_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [];
    }
    // Filter out all demo projects - user request: only user-created projects remain
    const userOnly = (parsed as Project[])
      .filter((p) => !isDemoProject(p))
      .map((p) => ({
        ...p,
        isDemo: false,
        tasks: Array.isArray(p.tasks) ? p.tasks : [],
        implementationEvidence: Array.isArray(p.implementationEvidence) ? p.implementationEvidence : [],
      }));

    saveProjects(userOnly);
    return userOnly;
  } catch {
    return [];
  }
}

export function saveProjects(projects: Project[]): void {
  try {
    // Only persist user-created projects
    const userOnly = projects.filter((p) => !isDemoProject(p));
    localStorage.setItem(PROJECTS_KEY, JSON.stringify(userOnly));
  } catch {
    // Storage quota exceeded or unavailable; keep runtime state alive
  }
}

export function resetToDemoProjects(): Project[] {
  // Clear projects when reset is requested so only fresh user workspace is kept
  saveProjects([]);
  return [];
}

export function clearAllLocalData(): void {
  try {
    localStorage.removeItem(PROJECTS_KEY);
    localStorage.removeItem(SETTINGS_KEY);
  } catch {
    // ignore
  }
}

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}
