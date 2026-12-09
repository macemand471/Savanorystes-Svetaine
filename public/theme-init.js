// Uždeda spalvų temą dar prieš piešiant puslapį, kad tamsi tema nesumirksėtų šviesiai.
// Ta pati taisyklė kaip src/js/settings.js (resolveTheme): pasirinkta tema arba šviesi.
(function () {
  var theme = 'light';
  try {
    if (localStorage.getItem('voluntis-theme') === 'dark') theme = 'dark';
  } catch {
    // Jei naršyklė neleidžia localStorage, liekame prie šviesios temos.
  }
  document.documentElement.dataset.theme = theme;
})();
