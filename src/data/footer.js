// Puslapio apačios stulpeliai (src/js/layout.js -> buildFooter).
// `key` – teksto raktas i18n, `href` – nuoroda. Be `href` rodomas paprastas tekstas.
// `auth: 'guest'` – rodoma tik neprisijungusiam, `auth: 'user'` – tik prisijungusiam
// (jo nuoroda veda į jo erdvę, žr. updateFooterAccount faile layout.js).
// Socialinių tinklų stulpelio kol kas nėra. Kai paskyros bus, pridėk jį, pvz.:
//   { titleKey: 'footer.col.social', items: [{ text: 'Instagram', href: 'https://www.instagram.com/...' }] }
// Adresą, darbo laiką, naudojimo taisykles ir prieinamumo puslapį pridėk tik tada, kai jie bus tikri.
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
      { key: 'footer.login', href: '/prisijungti', auth: 'guest' },
      { key: 'footer.register', href: '/registracija', auth: 'guest' },
      { key: 'footer.forgot', href: '/slaptazodis', auth: 'guest' },
      { key: 'footer.myArea', href: '/', auth: 'user' },
    ],
  },
  {
    titleKey: 'footer.col.contact',
    items: [
      { text: 'info@voluntis.lt', href: 'mailto:info@voluntis.lt' },
      { text: '+370 615 87724', href: 'tel:+37061587724' },
    ],
  },
];

// Apatinė eilutė su teisine informacija (atskirta brūkšneliais).
export const footerLegal = [
  { key: 'nav.privacy', href: '/privatumas' },
  { key: 'footer.cookies', href: '/privatumas#slapukai' },
];
