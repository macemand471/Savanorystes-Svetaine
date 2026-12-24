// 3D žemėlapio atkūrimas. Naršyklė gali bet kada atimti iš puslapio vaizdo plokštę (WebGL kontekstą):
// persikrovus vaizdo tvarkyklei, trūkstant atminties, kompiuteriui pabudus. Tada bandome iš naujo.

/** Po kiek milisekundžių bandome vėl: tarpai ilgėja, kad neapkrautume silpno įrenginio. */
export const RETRY_DELAYS = [1000, 4000, 15000];

/** Skaičiuoja bandymus ir paleidžia `start` iš naujo: po pauzės (`later`) arba iškart (`now`). */
export function createRetry(start, delays = RETRY_DELAYS) {
  let used = 0;
  let timer = null;
  return {
    /** Suplanuoja kitą bandymą. Grąžina false, jei automatinių bandymų nebeliko. */
    later() {
      if (timer !== null) return true;
      if (used >= delays.length) return false;
      timer = setTimeout(() => {
        timer = null;
        start();
      }, delays[used++]);
      return true;
    },
    now() {
      clearTimeout(timer);
      timer = null;
      start();
    },
  };
}
