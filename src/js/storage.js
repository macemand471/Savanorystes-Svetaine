// Naršyklės atmintis (localStorage), kuri nesugriauna puslapio.
// Kai naršyklė blokuoja visus slapukus, jau pats kreipimasis į localStorage meta klaidą.
// Tada įsimename tik kintamajame: puslapis veikia, bet jį perkrovus pasirinkimai dingsta.

/** Žyme pažymėtos veiklos (/veiklos). Atsijungus išvalomos (logOut, auth.js). */
export const SAVED_ACTIVITIES_KEY = 'voluntis-saved';

const remembered = new Map();

const temporaryStorage = {
  getItem: (key) => remembered.get(key) ?? null,
  setItem: (key, value) => remembered.set(key, String(value)),
  removeItem: (key) => remembered.delete(key),
};

/** Grąžina localStorage arba, jei ji užblokuota, laikiną atmintį. */
export function browserStorage() {
  try {
    return globalThis.localStorage ?? temporaryStorage;
  } catch {
    return temporaryStorage;
  }
}
