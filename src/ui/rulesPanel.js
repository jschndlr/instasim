import { control } from './controls.js';
import { events, triggerParams, targetParam, conditionKinds, newCondition } from '../engine/events.js';
import { normalizeRule, normalizeAction } from '../engine/schema.js';
import { ruleTemplates } from '../presets/ruleTemplates.js';

const visible = (def, obj) => !def.showIf || def.showIf(obj);

function selectEl(options, value) {
  const s = document.createElement('select');
  for (const [v, label] of options) {
    const o = document.createElement('option');
    o.value = v;
    o.textContent = label;
    s.append(o);
  }
  if (value !== undefined) s.value = value;
  return s;
}

function iconButton(text, title, onClick) {
  const b = document.createElement('button');
  b.textContent = text;
  b.title = title;
  b.addEventListener('click', onClick);
  return b;
}

// Builds the Rules section: each rule is "When <event>" plus a list of actions.
// changed({ rerender }) is called after every edit.
export function renderRules(root, cfg, actions, { changed, lockOpts }) {
  cfg.rules.forEach((rule, i) => {
    const card = document.createElement('div');
    card.className = 'rule';

    const head = document.createElement('div');
    head.className = 'rule-head';
    const en = document.createElement('input');
    en.type = 'checkbox';
    en.checked = rule.enabled !== false;
    en.title = 'Turn this rule on or off';
    en.addEventListener('change', () => {
      rule.enabled = en.checked;
      changed();
    });
    const when = document.createElement('span');
    when.textContent = 'When';
    const ev = selectEl(Object.entries(events).map(([k, e]) => [k, e.label]), rule.when);
    ev.addEventListener('change', () => {
      rule.when = ev.value;
      changed({ rerender: true });
    });
    head.append(
      en,
      when,
      ev,
      iconButton('⧉', 'Duplicate rule', () => {
        cfg.rules.splice(i + 1, 0, structuredClone(rule));
        changed({ rerender: true });
      }),
      iconButton('✕', 'Remove rule', () => {
        cfg.rules.splice(i, 1);
        changed({ rerender: true });
      }),
    );
    card.append(head);

    for (const [k, baseDef] of Object.entries(triggerParams)) {
      if (!visible(baseDef, rule)) continue;
      // The object list comes from the objects in this config.
      const def = k === 'object' ? { ...baseDef, options: ['any', ...(cfg.objects ?? []).map((o) => o.name)] } : baseDef;
      card.append(
        control(k, def, rule[k], (v) => {
          rule[k] = v;
          changed({ rerender: def.type !== 'number' || k === 'every' });
        }),
      );
    }

    // Conditions ("If ...")
    rule.conditions.forEach((c, j) => {
      const row = document.createElement('div');
      row.className = 'condition';
      const tag = document.createElement('span');
      tag.textContent = j ? 'and' : 'If';
      const kind = conditionKinds[c.what];
      const what = selectEl(Object.entries(conditionKinds).map(([k, d]) => [k, d.label]), c.what);
      what.addEventListener('change', () => {
        c.what = what.value;
        c.op = conditionKinds[c.what].ops[0];
        changed({ rerender: true });
      });
      const op = selectEl(kind.ops.map((o) => [o, o]), c.op);
      op.addEventListener('change', () => {
        c.op = op.value;
        changed();
      });
      row.append(tag, what, op);
      if (kind.value) {
        const val = document.createElement('input');
        val.type = kind.value === 'number' ? 'number' : 'text';
        val.value = kind.value === 'number' ? c.value : c.text;
        val.className = 'cond-value';
        val.addEventListener('change', () => {
          if (kind.value === 'number') c.value = Number(val.value);
          else c.text = val.value;
          changed();
        });
        row.append(val);
      } else {
        row.append(document.createElement('span'));
      }
      row.append(
        iconButton('✕', 'Remove condition', () => {
          rule.conditions.splice(j, 1);
          changed({ rerender: true });
        }),
      );
      card.append(row);
    });
    const addCond = document.createElement('button');
    addCond.className = 'add-condition';
    addCond.textContent = rule.conditions.length ? '+ and…' : '+ If… (condition)';
    addCond.addEventListener('click', () => {
      rule.conditions.push(newCondition());
      changed({ rerender: true });
    });
    card.append(addCond);

    // Actions
    rule.actions.forEach((a, j) => {
      const def = actions[a.type];
      const box = document.createElement('div');
      box.className = 'action';
      const ah = document.createElement('div');
      ah.className = 'action-head';
      const label = document.createElement('span');
      label.textContent = `→ ${def.label}`;
      const aen = document.createElement('input');
      aen.type = 'checkbox';
      aen.checked = a.enabled !== false;
      aen.title = 'Turn this action on or off';
      aen.addEventListener('change', () => {
        a.enabled = aen.checked;
        changed();
      });
      ah.append(
        aen,
        label,
        iconButton('✕', 'Remove action', () => {
          rule.actions.splice(j, 1);
          changed({ rerender: true });
        }),
      );
      box.append(ah);
      const params = def.perBall ? { target: targetParam, ...def.params } : def.params;
      for (const [k, pdef] of Object.entries(params)) {
        if (!visible(pdef, a)) continue;
        const el = control(
          k,
          pdef,
          a[k],
          (v) => {
            a[k] = v;
            changed({ rerender: pdef.type === 'select' || pdef.type === 'bool' });
          },
          lockOpts(`rules.${i}.actions.${j}.${k}`),
        );
        if (el) box.append(el);
      }
      card.append(box);
    });

    const addRow = document.createElement('div');
    addRow.className = 'add-row';
    const pick = selectEl([['', '+ Add action…'], ...Object.values(actions).map((d) => [d.id, d.label])], '');
    pick.addEventListener('change', () => {
      if (!pick.value) return;
      rule.actions.push(normalizeAction({ type: pick.value }, actions));
      changed({ rerender: true });
    });
    addRow.append(pick);
    card.append(addRow);
    root.append(card);
  });

  const addRow = document.createElement('div');
  addRow.className = 'add-row';
  const pick = selectEl([['', '+ Add rule…'], ...ruleTemplates.map((t, i) => [String(i), t.label])], '');
  pick.addEventListener('change', () => {
    if (pick.value === '') return;
    cfg.rules.push(normalizeRule(structuredClone(ruleTemplates[Number(pick.value)].rule), actions));
    changed({ rerender: true });
  });
  addRow.append(pick);
  root.append(addRow);
}
