// The one hover tooltip every chart shares. It uses #tooltip if the page has one, or adds it.

let tip = null;
function node() {
  if (!tip) {
    tip = document.getElementById('tooltip');
    if (!tip) {
      tip = Object.assign(document.createElement('div'), { id: 'tooltip', hidden: true });
      tip.setAttribute('role', 'tooltip');
      document.body.append(tip);
    }
  }
  return tip;
}

/** Show html just above the pointer, kept inside the window. */
export function showTip(evt, html) {
  const t = node();
  t.innerHTML = html; t.hidden = false;
  const w = t.offsetWidth;
  t.style.left = `${Math.min(innerWidth - w - 8, Math.max(8, evt.clientX - w / 2))}px`;
  t.style.top = `${evt.clientY - t.offsetHeight - 14}px`;
}

export function hideTip() { node().hidden = true; }
