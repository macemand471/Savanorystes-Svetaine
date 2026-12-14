<?php
// Duomenų bazės nustatymų pavyzdys. Nukopijuok į config.php ir įrašyk tikrus duomenis.
//
// Lokaliai: config.php šalia šio failo (saugyklos šaknyje). Jis yra .gitignore, į GitHub nepatenka.
// Hostinger: config.php įkelk į aplanką VIRŠ public_html (domains/voluntis.lt/config.php),
// kad jo niekas negalėtų atsisiųsti per naršyklę.
return [
    'db_host' => 'localhost', // lokaliai su Docker – '127.0.0.1'
    'db_name' => 'voluntis',
    'db_user' => 'voluntis',
    'db_password' => 'vietinis',
    // Bandomasis režimas: registracijos patikrinamos, bet neišsaugomos. Tikram paleidimui – false.
    'test_mode' => true,
    // Visi laiškai (slaptažodžio atkūrimas, patvirtinimai, priminimai). Siuntėjas – pašto dėžutė, sukurta hPanel -> El. paštai.
    'mail_from' => 'no-reply@voluntis.lt',
    // Tos pašto dėžutės slaptažodis. Laiškai siunčiami per smtp.hostinger.com (SSL, 465), todėl Gmail juos priima.
    // Jei tuščia, naudojamas PHP mail(), bet tokius laiškus Gmail dažnai atmeta.
    'smtp_password' => '',
    // Nuorodoms laiškuose (lokaliai – 'http://localhost:5173').
    'site_url' => 'https://voluntis.lt',
    // Tik kompiuteryje: true – laiškai nesiunčiami, o įrašomi į PHP klaidų žurnalą (terminale).
    'mail_debug' => false,
    // Vyriausiojo administratoriaus el. paštas: tik jis gali ištrinti kitus administratorius.
    // Tuščia – kitų administratorių ištrinti negali niekas.
    'super_admin_email' => '',
    // Mokslo metai (mėnuo-diena). Į valandų normą skaičiuojamos tik veiklos nuo pradžios datos.
    // Likus 2 mėn. iki pabaigos mokytojai ir mokyklos gauna laišką, kurie mokiniai ir klasės dar nesurinko valandų.
    // Komanda turi patikrinti datas kiekvienais metais.
    'school_year_start' => '09-01',
    'school_year_end' => '06-19',
];
