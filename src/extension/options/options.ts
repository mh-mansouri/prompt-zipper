import { LEVELS, type Level } from '../../core/types';
import { DEFAULT_METHOD, getMethod, METHODS } from '../../methods';
import {
  DEFAULTS,
  loadSettings,
  onSettingsChange,
  saveSettings,
  type Settings,
} from '../shared/settings';
import { SITES } from '../shared/sites';

/** The settings page. Every change is saved at once. */

const LEVEL_TEXT: Record<Level, string> = {
  light: 'Only phrases with an exact shorter form, such as "in order to" → "to".',
  normal: 'Also polite filler, such as "Could you please" and "Thanks!". Recommended.',
  aggressive:
    'Also words such as "very", and some "the" and "a". Read the result before you use it.',
};

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing #${id}`);
  return node as T;
}

/** One radio button or checkbox, with a name and a line of explanation. */
function choice(
  type: 'radio' | 'checkbox',
  group: string,
  value: string,
  name: string,
  description: string,
): HTMLLabelElement {
  const input = Object.assign(document.createElement('input'), { type, name: group, value });
  const title = Object.assign(document.createElement('strong'), { textContent: name });
  const small = Object.assign(document.createElement('small'), { textContent: description });
  const text = document.createElement('span');
  text.append(title, small);
  const label = Object.assign(document.createElement('label'), { className: 'choice' });
  label.append(input, text);
  return label;
}

const levelGroup = el('level');
const methodGroup = el('method');
const siteGroup = el('sites');
const saved = el('saved');

for (const level of LEVELS) {
  levelGroup.append(
    choice('radio', 'level', level, level[0]!.toUpperCase() + level.slice(1), LEVEL_TEXT[level]),
  );
}
for (const method of METHODS) {
  const name = method === DEFAULT_METHOD ? `${method.name} (recommended)` : method.name;
  methodGroup.append(choice('radio', 'method', method.id, name, method.description ?? ''));
}
for (const site of SITES) {
  siteGroup.append(choice('checkbox', 'sites', site.host, site.name, site.host));
}

const inputs = (group: HTMLElement) => [...group.querySelectorAll('input')];

/** Shows the settings, for example after they changed in the popup. */
function show(settings: Settings): void {
  const method = getMethod(settings.method) ?? DEFAULT_METHOD;
  for (const input of inputs(levelGroup)) input.checked = input.value === settings.level;
  for (const input of inputs(methodGroup)) input.checked = input.value === method.id;
  for (const input of inputs(siteGroup)) input.checked = !settings.offSites.includes(input.value);
}

let savedTimer: ReturnType<typeof setTimeout> | undefined;

async function save(change: Partial<Settings>): Promise<void> {
  clearTimeout(savedTimer);
  try {
    await saveSettings(change);
    saved.textContent = 'Saved';
    savedTimer = setTimeout(() => (saved.textContent = ''), 1500);
  } catch (error) {
    saved.textContent = `Could not save: ${String(error)}`;
  }
}

levelGroup.addEventListener('change', (e) => {
  void save({ level: (e.target as HTMLInputElement).value as Level });
});
methodGroup.addEventListener('change', (e) => {
  void save({ method: (e.target as HTMLInputElement).value });
});
siteGroup.addEventListener('change', () => {
  void save({
    offSites: inputs(siteGroup)
      .filter((i) => !i.checked)
      .map((i) => i.value),
  });
});
el('reset').addEventListener('click', () => {
  show({ ...DEFAULTS });
  void save({ ...DEFAULTS });
});

/** Chrome's own pages for these. Extensions may open them, but not link to them. */
const openTab = (url: string) => void chrome.tabs.create({ url });
el('change-shortcut').addEventListener('click', () => openTab('chrome://extensions/shortcuts'));
el('site-access').addEventListener('click', () =>
  openTab(`chrome://extensions/?id=${chrome.runtime.id}`),
);

async function showShortcut(): Promise<void> {
  const command = (await chrome.commands.getAll()).find((c) => c.name === 'zip');
  el('shortcut').textContent = command?.shortcut || 'not set';
}

show({ ...DEFAULTS });
loadSettings().then(show, (error: unknown) => {
  saved.textContent = `Could not load the settings: ${String(error)}`;
});
onSettingsChange(show);
void showShortcut().catch(() => (el('shortcut').textContent = 'unknown'));
