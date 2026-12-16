// Apsauga, kad žemėlapio paveikslėlio nebūtų lengva nusikopijuoti:
// paspaudus dešinį pelės klavišą nerodomas meniu „Išsaugoti / Kopijuoti paveikslėlį“,
// paveikslėlio negalima nutempti į kitą langą, o telefone ilgas paspaudimas neatidaro meniu.
// Pastaba: ekrano nuotraukos (screenshot) uždrausti neįmanoma – tai tik apsunkina kopijavimą.

const BLOCKED_EVENTS = ['contextmenu', 'dragstart', 'selectstart'];

function block(event) {
  event.preventDefault();
}

/** Uždraudžia kopijavimo meniu ir tempimą nurodytiems elementams (pvz. žemėlapio canvas). */
export function protectFromCopy(...elements) {
  for (const element of elements) {
    if (!element) continue;
    element.classList.add('no-copy');
    for (const name of BLOCKED_EVENTS) element.addEventListener(name, block);
  }
}
