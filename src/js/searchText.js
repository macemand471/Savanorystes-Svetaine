/**
 * Tekstas paieškai: mažosios raidės, be lietuviškų ženklų (ą -> a, š -> s) ir be kabučių.
 * Taip „sunu“ randa „Šunų“. Paverčiame ir tai, ko ieškoma, ir tai, kur ieškoma.
 */
export function searchText(text) {
  return String(text)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // nuimame nosines, varneles ir pan.
    .replace(/[„“"'«»]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
