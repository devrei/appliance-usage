// @ts-check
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

/** Show html next to the pointer, kept inside the window. */
export function showTip(evt, html) {
  const t = node();
  t.innerHTML = html; t.hidden = false;
  const w = t.offsetWidth;
  t.style.left = `${Math.min(innerWidth - w - 8, Math.max(8, evt.clientX - w / 2))}px`;
  // Above the pointer, or below it when there is no room (a finger near the top of a phone screen).
  const above = evt.clientY - t.offsetHeight - 14;
  t.style.top = `${above >= 8 ? above : evt.clientY + 18}px`;
}

// On touch screens a tapped tooltip never gets a mouseleave; scrolling the page puts it away.
addEventListener('scroll', () => { if (tip) tip.hidden = true; }, { passive: true });

export function hideTip() { node().hidden = true; }
