import type { Project } from '../types/buildsignal';
import { createSampleProjects } from '../data/samples';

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
  activeProjectId: 'proj-transit-demo',
};

export function loadProjects(): Project[] {
  try {
    const raw = localStorage.getItem(PROJECTS_KEY);
    if (!raw) {
      const seeded = createSampleProjects();
      saveProjects(seeded);
      return seeded;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      const seeded = createSampleProjects();
      saveProjects(seeded);
      return seeded;
    }
    const normalized = (parsed as Project[]).map((p) => ({
      ...p,
      tasks: Array.isArray(p.tasks) ? p.tasks : [],
      implementationEvidence: Array.isArray(p.implementationEvidence) ? p.implementationEvidence : [],
    }));
    const hasTransitDemo = normalized.some((p) => p.id === 'proj-transit-demo');
    if (!hasTransitDemo) {
      const transit = createSampleProjects().find((p) => p.id === 'proj-transit-demo');
      if (transit) {
        const merged = [transit, ...normalized];
        saveProjects(merged);
        return merged;
      }
    }
    return normalized;
  } catch {
    return createSampleProjects();
  }
}

export function saveProjects(projects: Project[]): void {
  try {
    localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects));
  } catch {
    // Storage quota exceeded or unavailable; keep runtime state alive
  }
}

export function resetToDemoProjects(): Project[] {
  const seeded = createSampleProjects();
  saveProjects(seeded);
  return seeded;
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
