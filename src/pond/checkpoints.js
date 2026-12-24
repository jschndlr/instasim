// The Checkpoints part of the panel: save the pond, go back to a saved one, and backup files.
import { $, note, twice } from './ui.js';
import { checkpoints, checkpoint, addPoint, removePoint, setPoints, cleanPoints, kept } from './store.js';
import { unpack } from './sim/save.js';
import { dayOf } from './reel/reel.js';
import { saveFile } from './files.js';

const FULL = 'No room left in this browser. Delete a checkpoint first';
const KIND = 'instasim-koi-pond';

// page: { life() the pond as data, load(life), picture() a small jpeg, sliders(), setSliders(values), onChange() }
export function createCheckpoints(page) {
  // Saves the pond before something big. False means there was no room, so the big thing should wait.
  function before(what) {
    const ok = addPoint({ name: `Before ${what}`, auto: true, thumb: page.picture(), state: page.life() });
    if (!ok) note(FULL);
    show();
    return ok;
  }

  function show() {
    const list = checkpoints().slice().sort((a, b) => b.at - a.at);
    $('points').replaceChildren(...list.map((c) => {
      const li = document.createElement('li');
      const img = document.createElement('img');
      if (c.thumb) img.src = c.thumb;
      img.alt = '';
      const text = document.createElement('div');
      const name = document.createElement('b');
      name.textContent = c.name;
      const when = document.createElement('span');
      when.textContent = `Day ${dayOf(c.state.hours).toLocaleString('en')} · saved ${new Date(c.at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`;
      const row = document.createElement('div');
      row.className = 'row';
      const back = document.createElement('button');
      back.textContent = 'Go back to this';
      back.onclick = () => {
        let life;
        try {
          life = unpack(checkpoint(c.id).state);
        } catch (e) {
          return note(e.message);
        }
        if (!before(`going back to “${c.name.slice(0, 40)}”`)) return;
        page.load(life);
        note(`Back at Day ${dayOf(life.hours)}`);
      };
      const del = document.createElement('button');
      del.textContent = 'Delete';
      twice(del, 'Press again', () => {
        removePoint(c.id);
        show();
      });
      row.append(back, del);
      text.append(name, when, row);
      li.append(img, text);
      return li;
    }));
    $('no-points').hidden = list.length > 0;
    page.onChange();
  }

  $('point-form').onsubmit = (e) => {
    e.preventDefault();
    const life = page.life();
    const name = $('point-name').value.trim() || `Day ${dayOf(life.hours)}`;
    if (!addPoint({ name, thumb: page.picture(), state: life })) return note(FULL);
    $('point-name').value = '';
    show();
    note(`Saved “${name}”`);
  };

  $('backup').onclick = async () => {
    const life = page.life();
    const data = { kind: KIND, version: 1, pond: life, checkpoints: checkpoints(), sliders: page.sliders() };
    try {
      await saveFile(new Blob([JSON.stringify(data)], { type: 'application/json' }), `koi-pond-day-${dayOf(life.hours)}.json`);
    } catch (e) {
      note(e.message);
    }
  };
  $('import').onclick = () => $('import-file').click();
  $('import-file').onchange = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      let data;
      try {
        data = JSON.parse(await file.text());
      } catch {
        throw new Error('This file is not a koi pond backup');
      }
      if (data?.kind !== KIND) throw new Error('This file is not a koi pond backup');
      const life = unpack(data.pond);
      const incoming = cleanPoints(data.checkpoints).filter((c) => {
        try {
          return unpack(c.state);
        } catch {
          return false;
        }
      });
      if (!before('opening a backup')) return;
      const ids = new Set(checkpoints().map((c) => c.id));
      const all = setPoints([...checkpoints(), ...incoming.filter((c) => !ids.has(c.id))]);
      page.setSliders(data.sliders ?? {});
      page.load(life);
      show();
      note(all ? `Opened the backup at Day ${dayOf(life.hours)}` : 'Opened the pond, but there was no room for its checkpoints', 5);
    } catch (err) {
      note(err.message, 5);
    }
  };
  if (!kept) $('points-hint').textContent = 'This browser is not keeping anything between visits. Save a backup file before you leave.';
  show();
  return { before, show };
}
