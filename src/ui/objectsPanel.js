import { control } from './controls.js';
import { objectParams } from '../engine/objects.js';
import { defaultsFor, normalizeRule } from '../engine/schema.js';
import { objectTemplates } from '../presets/objectTemplates.js';

function uniqueName(cfg, base) {
  const names = new Set((cfg.objects ?? []).map((o) => o.name));
  if (!names.has(base)) return base;
  for (let i = 2; ; i++) if (!names.has(`${base} ${i}`)) return `${base} ${i}`;
}

// The Objects section: extra lines, circles and boxes, each solid or a see-through zone.
export function renderObjects(root, cfg, actions, { changed, lockOpts }) {
  cfg.objects ??= [];
  cfg.objects.forEach((obj, i) => {
    const card = document.createElement('div');
    card.className = 'object';
    const head = document.createElement('div');
    head.className = 'rule-head';
    const en = document.createElement('input');
    en.type = 'checkbox';
    en.checked = obj.enabled !== false;
    en.title = 'Turn this object on or off';
    en.addEventListener('change', () => {
      obj.enabled = en.checked;
      changed();
    });
    const title = document.createElement('span');
    title.textContent = obj.name;
    const rm = document.createElement('button');
    rm.textContent = '✕';
    rm.title = 'Remove object';
    rm.addEventListener('click', () => {
      cfg.objects.splice(i, 1);
      changed({ rerender: true });
    });
    head.append(en, title, rm);
    card.append(head);

    for (const [k, def] of Object.entries(objectParams)) {
      if (def.showIf && !def.showIf(obj)) continue;
      card.append(
        control(k, def, obj[k], (v) => {
          if (k === 'name') {
            // Keep rules pointing at this object when it's renamed.
            const name = uniqueName({ objects: cfg.objects.filter((o) => o !== obj) }, v.trim() || 'Object');
            for (const r of cfg.rules) if (r.object === obj.name) r.object = name;
            obj.name = name;
            title.textContent = name;
            changed(); // no re-render, so typing isn't interrupted
            return;
          }
          obj[k] = v;
          changed({ rerender: def.type === 'select' || def.type === 'bool' });
        }, k === 'name' ? undefined : lockOpts(`objects.${i}.${k}`)),
      );
    }
    root.append(card);
  });

  const row = document.createElement('div');
  row.className = 'add-row';
  const pick = document.createElement('select');
  pick.innerHTML = '<option value="">+ Add object…</option>';
  objectTemplates.forEach((t, i) => {
    const o = document.createElement('option');
    o.value = String(i);
    o.textContent = t.label;
    pick.append(o);
  });
  pick.addEventListener('change', () => {
    if (pick.value === '') return;
    const t = structuredClone(objectTemplates[Number(pick.value)]);
    const name = uniqueName(cfg, t.object.name);
    cfg.objects.push({ enabled: true, ...defaultsFor(objectParams), ...t.object, name });
    for (const rule of [t.rule, ...(t.rules ?? [])].filter(Boolean)) {
      if (rule.when === 'object') rule.object = name;
      cfg.rules.push(normalizeRule(rule, actions));
    }
    changed({ rerender: true });
  });
  row.append(pick);
  root.append(row);
}
