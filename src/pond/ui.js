// Small helpers for the page's controls.
export const $ = (id) => document.getElementById(id);

export const press = (group, id) => [...$(group).children].forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === String(id))));

export function buttons(group, list, onClick, toggles = true) {
  for (const [id, label] of list) {
    const b = document.createElement('button');
    b.dataset.id = id;
    b.textContent = label;
    if (toggles) b.setAttribute('aria-pressed', 'false');
    b.onclick = () => onClick(id);
    $(group).append(b);
  }
}

// For things that can't be taken back: the button asks for a second press within 4 seconds.
export function twice(button, ask, act) {
  const label = button.textContent;
  let timer = null;
  const calm = () => {
    clearTimeout(timer);
    timer = null;
    button.textContent = label;
  };
  button.onclick = () => {
    if (!timer) {
      button.textContent = ask;
      timer = setTimeout(calm, 4000);
      return;
    }
    calm();
    act();
  };
}

let timer;
export function note(text, seconds = 3.5) {
  $('note').textContent = text;
  $('note').classList.add('on');
  clearTimeout(timer);
  timer = setTimeout(() => $('note').classList.remove('on'), seconds * 1000);
}
