// Puslapio apačios stulpeliai (src/js/layout.js -> buildFooter).
// `key` – teksto raktas i18n, `href` – nuoroda. Be `href` rodomas paprastas tekstas.
// TODO: komanda turi įrašyti tikrus kontaktus ir socialinių tinklų nuorodas.
export const footerColumns = [
  {
    titleKey: 'footer.col.platform',
    items: [
      { key: 'nav.opportunities', href: '/veiklos' },
      { key: 'nav.students', href: '/mokiniams' },
      { key: 'nav.schools', href: '/mokykloms' },
      { key: 'nav.teachers', href: '/mokytojams' },
      { key: 'nav.organizations', href: '/organizacijoms' },
    ],
  },
  {
    titleKey: 'footer.col.account',
    items: [
      { key: 'footer.login', href: '/prisijungti' },
      { key: 'footer.register', href: '/registracija' },
      { key: 'footer.forgot', href: '/slaptazodis' },
    ],
  },
  {
    titleKey: 'footer.col.contact',
    items: [
      { key: 'footer.sample.email' },
      { key: 'footer.sample.phone' },
      { key: 'footer.sample.address' },
      { key: 'footer.sample.hours' },
    ],
  },
  {
    titleKey: 'footer.col.social',
    items: [{ text: 'Facebook' }, { text: 'Instagram' }, { text: 'TikTok' }, { text: 'LinkedIn' }],
  },
];

// Apatinė eilutė su teisine informacija (atskirta brūkšneliais).
export const footerLegal = [
  { key: 'nav.privacy', href: '/privatumas' },
  { key: 'footer.sample.terms' },
  { key: 'footer.sample.cookies' },
  { key: 'footer.sample.accessibility' },
];
