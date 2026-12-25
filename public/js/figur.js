/* Liten bild av spelaren i valda färger. Färgerna är kontrollerade av servern (#rrggbb). */
export function figur({ jacket, hat }) {
  const el = document.createElement('span');
  el.innerHTML = '<svg class="figur" viewBox="0 0 48 48" aria-hidden="true"><path class="j" d="M6 48c0-9 7-13 18-13s18 4 18 13z"/><circle cx="24" cy="25" r="11" fill="#f0b48c"/><path class="m" d="M12 22a12 12 0 0 1 24 0z"/><rect x="10" y="20" width="28" height="5" rx="2.5" fill="#fff"/><circle cx="24" cy="8" r="4" fill="#fff"/><circle cx="20" cy="28" r="1.5" fill="#12304f"/><circle cx="28" cy="28" r="1.5" fill="#12304f"/><path d="M20 32q4 3 8 0" fill="none" stroke="#7a1220" stroke-width="1.5" stroke-linecap="round"/></svg>';
  el.querySelector('.j').style.fill = jacket; el.querySelector('.m').style.fill = hat;
  return el.firstChild;
}
