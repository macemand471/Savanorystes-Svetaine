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
];
