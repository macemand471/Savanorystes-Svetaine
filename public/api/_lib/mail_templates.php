<?php
// Automatinių laiškų tekstai (lietuvių ir anglų kalba).
// Tekste {vardas} pakeičiamas reikšme iš $vars, pvz. ['title' => 'Pagalba gyvūnų prieglaudai'].
// Mokiniams rašome „tu“, mokytojams, mokykloms ir organizacijoms – „jūs“.
declare(strict_types=1);

const MAIL_TEMPLATES = [
    // --- Patvirtinimai: siunčiami iškart po veiksmo ---
    // „welcome_“ laiškuose nerašome nieko, ką įvedė žmogus formoje (išskyrus vardą iš raidžių): registruojantis
    // galima nurodyti svetimą el. paštą, tad kitaip Voluntis vardu būtų galima išsiųsti bet kokią nuorodą.
    'welcome_student' => [
        'lt' => ['Sveikas prisijungęs prie Voluntis', "Labas, {name},\n\nTavo Voluntis paskyra sukurta. Čia rasi socialinės-pilietinės veiklos Vilniuje, į jas užsirašysi ir matysi savo patvirtintas valandas.\n\nTavo erdvė: {link}"],
        'en' => ['Welcome to Voluntis', "Hi {name},\n\nYour Voluntis account is ready. Find community activities in Vilnius, sign up and see your confirmed hours.\n\nYour space: {link}"],
    ],
    'welcome_teacher' => [
        'lt' => ['Jūsų Voluntis paskyra sukurta', "Sveiki, {name},\n\nJūsų mokytojo paskyra sukurta. Kad galėtumėte kurti klases, paskyrą turi patvirtinti jūsų mokykla arba Voluntis komanda. Apie patvirtinimą parašysime laišku.\n\nJūsų erdvė: {link}"],
        'en' => ['Your Voluntis account is ready', "Hello {name},\n\nYour teacher account has been created. Before you can create classes, your school or the Voluntis team needs to approve it. We will email you when that happens.\n\nYour space: {link}"],
    ],
    'welcome_organization' => [
        'lt' => ['Gavome jūsų organizacijos registraciją', "Sveiki, {name},\n\nGavome jūsų organizacijos registraciją. Voluntis komanda patikrins organizacijos duomenis ir parašys, kai paskyra bus patvirtinta. Kol laukiate, jau galite ruošti veiklų juodraščius.\n\nJūsų erdvė: {link}"],
        'en' => ['We received your organisation registration', "Hello {name},\n\nWe received your organisation registration. The Voluntis team will check it and email you once it is approved. Meanwhile you can already prepare activity drafts.\n\nYour space: {link}"],
    ],
    'welcome_school' => [
        'lt' => ['Gavome jūsų mokyklos registraciją', "Sveiki, {name},\n\nGavome jūsų mokyklos registraciją. Voluntis komanda ją patikrins ir parašys, kai paskyra bus patvirtinta.\n\nJūsų erdvė: {link}"],
        'en' => ['We received your school registration', "Hello {name},\n\nWe received your school registration. The Voluntis team will check it and email you once it is approved.\n\nYour space: {link}"],
    ],
    // Vietoj „welcome_“, kai paleista migracija 021.
    'verify_email_student' => [
        'lt' => ['Patvirtink savo el. paštą', "Labas, {name},\n\nŠiuo el. paštu sukurta Voluntis paskyra. Kad patvirtintum, jog paštas tikrai tavo, paspausk nuorodą ir, jei reikės, prisijunk:\n\n{link}\n\nNuoroda galioja {hours} val. ir veikia vieną kartą.\n\nJei paskyros nekūrei, nuorodos nespausk ir nieko nedaryk."],
        'en' => ['Confirm your email', "Hi {name},\n\nA Voluntis account was created with this email. To confirm that the email is really yours, open this link and sign in if asked:\n\n{link}\n\nThe link works for {hours} hours and only once.\n\nIf you did not create an account, do not open the link. You don't need to do anything."],
    ],
    'verify_email' => [
        'lt' => ['Patvirtinkite savo el. paštą', "Sveiki, {name},\n\nŠiuo el. paštu sukurta Voluntis paskyra. Kad ją galėtume patvirtinti, paspauskite nuorodą ir, jei reikės, prisijunkite:\n\n{link}\n\nNuoroda galioja {hours} val. ir veikia vieną kartą. Tada paskyrą patikrins mokykla arba Voluntis komanda ir apie patvirtinimą parašysime laišku.\n\nJei paskyros nekūrėte, nieko nedarykite: be jūsų patvirtinimo ji neveiks."],
        'en' => ['Confirm your email', "Hello {name},\n\nA Voluntis account was created with this email. So that we can approve it, open this link and sign in if asked:\n\n{link}\n\nThe link works for {hours} hours and only once. Then your school or the Voluntis team will check the account and we will email you once it is approved.\n\nIf you did not create an account, do nothing: it will not work without your confirmation."],
    ],
    'approved_organization' => [
        'lt' => ['Jūsų organizacija patvirtinta', "Sveiki, {name},\n\n„{place}“ patvirtinta Voluntis platformoje. Dabar jūsų paskelbtas veiklas mato mokiniai, o po veiklos galite patvirtinti jų valandas.\n\nJūsų erdvė: {link}"],
        'en' => ['Your organisation is approved', "Hello {name},\n\n\"{place}\" is now approved on Voluntis. Students can see your published activities, and after each activity you can confirm their hours.\n\nYour space: {link}"],
    ],
    'approved_school' => [
        'lt' => ['Jūsų mokykla patvirtinta', "Sveiki, {name},\n\n„{place}“ patvirtinta Voluntis platformoje. Dabar galite kurti mokyklos veiklas ir patvirtinti savo mokytojus. Klases kuria patys mokytojai.\n\nJūsų erdvė: {link}"],
        'en' => ['Your school is approved', "Hello {name},\n\n\"{place}\" is now approved on Voluntis. You can create school activities and approve your teachers. Classes are created by the teachers themselves.\n\nYour space: {link}"],
    ],
    'approved_teacher' => [
        'lt' => ['Jūsų mokytojo paskyra patvirtinta', "Sveiki, {name},\n\nJūsų mokytojo paskyra patvirtinta. Dabar galite kurti klases, priimti mokinius ir matyti jų valandas.\n\nJūsų erdvė: {link}"],
        'en' => ['Your teacher account is approved', "Hello {name},\n\nYour teacher account is approved. You can now create classes, accept students and see their hours.\n\nYour space: {link}"],
    ],
    // Mokykla kviečia mokytoją (mokykla/pakviesti.php). Gavėjo vardo nežinome, paskyros jis dar neturi.
    'invite_teacher' => [
        'lt' => ['Mokykla kviečia jus į Voluntis', "Sveiki,\n\n{school} kviečia jus prisijungti prie Voluntis – platformos, kurioje mokiniai randa socialines-pilietines veiklas, o mokytojai mato savo klasės patvirtintas valandas.\n\nSusikurkite mokytojo paskyrą (mokyklos pavadinimas jau bus įrašytas, jo nekeiskite):\n{link}\n\nTada mokykla patvirtins jūsų paskyrą ir galėsite kurti klases. Jei mokytojo paskyrą jau turite, antros kurti nereikia.\n\nJei šio kvietimo nelaukėte, nieko nedarykite: paskyra be jūsų nebus sukurta."],
        'en' => ['Your school invites you to Voluntis', "Hello,\n\n{school} invites you to join Voluntis, a platform where students find community activities and teachers see their class's confirmed hours.\n\nCreate your teacher account (the school name is already filled in, please keep it as it is):\n{link}\n\nYour school will then approve your account and you can create classes. If you already have a teacher account, you don't need another one.\n\nIf you were not expecting this invitation, do nothing: no account will be created without you."],
    ],
    // Administratoriaus prisijungimo kodas (_lib/admin_code.php).
    'admin_code' => [
        'lt' => ['Voluntis prisijungimo kodas', "Sveiki, {name},\n\nJūsų prisijungimo kodas: {code}\n\nJis galioja {minutes} min. ir tinka vieną kartą. Kodo niekam nesakykite.\n\nJei dabar nesijungiate, kažkas žino jūsų slaptažodį. Iškart susikurkite naują: {link}"],
        'en' => ['Voluntis sign-in code', "Hello {name},\n\nYour sign-in code: {code}\n\nIt works once and expires in {minutes} minutes. Never share it.\n\nIf you are not signing in right now, someone knows your password. Create a new one straight away: {link}"],
    ],
    // Kai paskyros slaptažodis spėliojamas iš daug tinklų (_lib/login_alert.php).
    'login_guessing_student' => [
        'lt' => ['Kažkas bando prisijungti prie tavo paskyros', "Labas, {name},\n\nPrie tavo Voluntis paskyros daug kartų bandyta prisijungti su neteisingu slaptažodžiu. Tokius bandymus ribojame, todėl kurį laiką gali tekti palaukti ir tau.\n\nJei tai ne tu ir tavo slaptažodis lengvas arba naudojamas ir kitur, susikurk naują: {link}\n\nSlaptažodžio niekam nesakyk. Mes jo niekada neprašome."],
        'en' => ['Someone is trying to sign in to your account', "Hi {name},\n\nThere have been many attempts to sign in to your Voluntis account with a wrong password. We limit such attempts, so you may have to wait a little too.\n\nIf this wasn't you and your password is simple or used elsewhere, create a new one: {link}\n\nNever share your password. We never ask for it."],
    ],
    'login_guessing' => [
        'lt' => ['Kažkas bando prisijungti prie jūsų paskyros', "Sveiki, {name},\n\nPrie jūsų Voluntis paskyros daug kartų bandyta prisijungti su neteisingu slaptažodžiu. Tokius bandymus ribojame, todėl kurį laiką gali tekti palaukti ir jums.\n\nJei tai ne jūs ir jūsų slaptažodis lengvas arba naudojamas ir kitur, susikurkite naują: {link}\n\nSlaptažodžio niekam nesakykite. Mes jo niekada neprašome."],
        'en' => ['Someone is trying to sign in to your account', "Hello {name},\n\nThere have been many attempts to sign in to your Voluntis account with a wrong password. We limit such attempts, so you may have to wait a little too.\n\nIf this wasn't you and your password is simple or used elsewhere, create a new one: {link}\n\nNever share your password. We never ask for it."],
    ],
    'signup' => [
        'lt' => ['Užsirašei į veiklą', "Labas, {name},\n\nTu užsirašei į veiklą „{title}“.\n\nKada: {when}\nKur: {address}\nOrganizatorius: {organization}\n\nDieną prieš veiklą atsiųsime priminimą. Jei negalėsi ateiti, atsisakyk savo erdvėje, kad vieta atitektų kitam: {link}"],
        'en' => ['You signed up for an activity', "Hi {name},\n\nYou signed up for \"{title}\".\n\nWhen: {when}\nWhere: {address}\nOrganiser: {organization}\n\nWe will send a reminder the day before. If you can't come, cancel in your space so someone else can take the spot: {link}"],
    ],
    'signup_school' => [
        'lt' => ['Užsirašei į mokyklos veiklą', "Labas, {name},\n\nTu užsirašei į mokyklos veiklą „{title}“ ({when}).\n\nDieną prieš veiklą atsiųsime priminimą. Daugiau – tavo erdvėje: {link}"],
        'en' => ['You signed up for a school activity', "Hi {name},\n\nYou signed up for the school activity \"{title}\" ({when}).\n\nWe will send a reminder the day before. More in your space: {link}"],
    ],
    'cancelled' => [
        'lt' => ['Veikla atšaukta', "Labas, {name},\n\nDeja, veikla „{title}“ ({when}) atšaukta. Kitų veiklų rasi čia: {link}"],
        'en' => ['Activity cancelled', "Hi {name},\n\nUnfortunately \"{title}\" ({when}) has been cancelled. Find other activities here: {link}"],
    ],
    // {place} – eilutė „Kur: …“ arba tuščia (mokyklos veikla vietos neturi).
    'changed' => [
        'lt' => ['Pasikeitė veiklos laikas arba vieta', "Labas, {name},\n\nPasikeitė veiklos „{title}“, į kurią užsirašei, laikas arba vieta. Dabar yra taip:\n\nKada: {when}{place}\n\nJei negalėsi ateiti, atsisakyk savo erdvėje, kad vieta atitektų kitam: {link}"],
        'en' => ['Activity time or place has changed', "Hi {name},\n\nThe time or place of \"{title}\", which you signed up for, has changed. It is now:\n\nWhen: {when}{place}\n\nIf you can't come, cancel in your space so someone else can take the spot: {link}"],
    ],
    'restored' => [
        'lt' => ['Atšaukta veikla vis dėlto vyks', "Labas, {name},\n\nVeikla „{title}“ buvo atšaukta, bet vis dėlto vyks. Tavo vieta joje išliko.\n\nKada: {when}{place}\n\nJei negalėsi ateiti, atsisakyk savo erdvėje, kad vieta atitektų kitam: {link}"],
        'en' => ['Cancelled activity will take place after all', "Hi {name},\n\n\"{title}\" was cancelled, but it will take place after all. You still have your spot.\n\nWhen: {when}{place}\n\nIf you can't come, cancel in your space so someone else can take the spot: {link}"],
    ],
    'hours_confirmed' => [
        'lt' => ['Tavo valandos patvirtintos', "Labas, {name},\n\n{who} patvirtino tavo valandas už veiklą „{title}“: {hours} val. Jos jau matomos tavo profilyje ir mokytojui.\n\nTavo valandos: {link}"],
        'en' => ['Your hours are confirmed', "Hi {name},\n\n{who} confirmed your hours for \"{title}\": {hours} h. You and your teacher can now see them.\n\nYour hours: {link}"],
    ],
    'hours_rejected' => [
        'lt' => ['Valandos nepatvirtintos', "Labas, {name},\n\n{who} nepatvirtino valandų už veiklą „{title}“ (pavyzdžiui, jei tavęs nebuvo veikloje). Jei manai, kad tai klaida, pasikalbėk su savo mokytoju.\n\nTavo valandos: {link}"],
        'en' => ['Hours not confirmed', "Hi {name},\n\n{who} did not confirm your hours for \"{title}\" (for example, if you were not there). If you think this is a mistake, talk to your teacher.\n\nYour hours: {link}"],
    ],

    // --- Priminimai: siunčia cron (public/api/cron/laiskai.php) ---
    'remind_activity' => [
        'lt' => ['Priminimas: veikla jau rytoj', "Labas, {name},\n\nPrimename, kad užsirašei į veiklą „{title}“.\n\nKada: {when}\nKur: {address}\nOrganizatorius: {organization}\n\nJei negalėsi ateiti, atsisakyk savo erdvėje: {link}"],
        'en' => ['Reminder: your activity is tomorrow', "Hi {name},\n\nA reminder that you signed up for \"{title}\".\n\nWhen: {when}\nWhere: {address}\nOrganiser: {organization}\n\nIf you can't come, cancel in your space: {link}"],
    ],
    'remind_school_activity' => [
        'lt' => ['Priminimas: mokyklos veikla jau rytoj', "Labas, {name},\n\nPrimename, kad rytoj ({when}) vyksta mokyklos veikla „{title}“, į kurią užsirašei.\n\nTavo erdvė: {link}"],
        'en' => ['Reminder: school activity tomorrow', "Hi {name},\n\nA reminder that the school activity \"{title}\" you signed up for is tomorrow ({when}).\n\nYour space: {link}"],
    ],
    // „Pranešk man“ (_lib/activity_subscriptions.php). Gavėjas gali būti ir ne tas, kas įrašė adresą.
    'activities_confirm' => [
        'lt' => ['Patvirtink, kad nori gauti pranešimus', "Labas,\n\nVoluntis veiklų puslapyje įrašytas šis el. paštas, kad gautum laiškus apie naujas veiklas. Jei to nori, paspausk nuorodą:\n\n{link}\n\nNuoroda galioja {hours} val. Jei tau dar nėra 14 metų, tai turi padaryti tėvai.\n\nJei adreso neįrašei, nieko nedaryk: laiškų nesiųsime, o adresą ištrinsime."],
        'en' => ['Confirm that you want notifications', "Hi,\n\nThis email was entered on the Voluntis activities page to get emails about new activities. If you want them, open this link:\n\n{link}\n\nThe link works for {hours} hours. If you are under 14, a parent has to do this.\n\nIf you did not enter this address, do nothing: we will not send emails and will delete the address."],
    ],
    'activities_new' => [
        'lt' => ['Atsirado naujų veiklų', "Labas,\n\nVoluntis atsirado naujų veiklų:\n\n{list}\n\nVisos veiklos: {link}\n\nNebenori gauti šių laiškų? Atsisakyk čia: {unsubscribe}"],
        'en' => ['New activities on Voluntis', "Hi,\n\nThere are new activities on Voluntis:\n\n{list}\n\nAll activities: {link}\n\nDon't want these emails? Stop them here: {unsubscribe}"],
    ],
    'deletion_warning' => [
        'lt' => ['Tavo Voluntis paskyra bus ištrinta', "Labas, {name},\n\nĮ tavo Voluntis paskyrą niekas neprisijungė beveik metus. Nenaudojamų paskyrų nelaikome, todėl po {days} d. ji bus ištrinta kartu su veiklomis ir valandomis.\n\nJei paskyros dar reikia, tiesiog prisijunk: {link}\n\nJei nebereikia, nieko daryti nereikia."],
        'en' => ['Your Voluntis account will be deleted', "Hi {name},\n\nNobody has signed in to your Voluntis account for almost a year. We don't keep unused accounts, so in {days} days it will be deleted together with its activities and hours.\n\nIf you still need it, just sign in: {link}\n\nIf not, you don't need to do anything."],
    ],
    // Įspėjimai prieš vasaros atostogas (_lib/lagging_reminders.php). {classes} – eilutės „klasė: X / Y, 0 h – Z“.
    'remind_lagging_teacher' => [
        'lt' => ['Kai kurie mokiniai dar nesurinko valandų', "Sveiki, {name},\n\nIki mokslo metų pabaigos ({date}) liko {days} d. Kai kurie jūsų klasių mokiniai dar neįvykdė socialinės-pilietinės veiklos valandų normos.\n\nKlasė: neįvykdė normos / visi mokiniai, 0 h – dar neturi nė vienos patvirtintos valandos.\n{classes}\n\nKas tiksliai atsilieka, matysite savo erdvėje. Dar spėsite paskatinti juos užsirašyti į veiklas: {link}"],
        'en' => ['Some students have not collected their hours yet', "Hello {name},\n\nThere are {days} days left until the end of the school year ({date}). Some students in your classes have not reached the required community service hours yet.\n\nClass: below the requirement / all students, 0 h – no confirmed hours yet.\n{classes}\n\nYou can see exactly who is behind in your space. There is still time to encourage them to sign up for activities: {link}"],
    ],
    'remind_lagging_school' => [
        'lt' => ['Kai kurios klasės dar nesurinko valandų', "Sveiki, {name},\n\nIki mokslo metų pabaigos ({date}) liko {days} d. Šiose mokyklos klasėse dar yra mokinių, neįvykdžiusių socialinės-pilietinės veiklos valandų normos.\n\nKlasė (mokytojas): neįvykdė normos / visi mokiniai, 0 h – dar neturi nė vienos patvirtintos valandos.\n{classes}\n\nVisa suvestinė – mokyklos analitikoje: {link}"],
        'en' => ['Some classes have not collected their hours yet', "Hello {name},\n\nThere are {days} days left until the end of the school year ({date}). These classes still have students below the required community service hours.\n\nClass (teacher): below the requirement / all students, 0 h – no confirmed hours yet.\n{classes}\n\nFull overview in your school analytics: {link}"],
    ],
    'remind_hours' => [
        'lt' => ['Laukia valandų patvirtinimas', "Sveiki, {name},\n\nVeikla „{title}“ ({when}) jau įvyko. {count} mok. laukia, kol patvirtinsite arba atmesite jų valandas. Be patvirtinimo valandos neįskaitomos.\n\nPatvirtinti: {link}"],
        'en' => ['Hours are waiting for your confirmation', "Hello {name},\n\n\"{title}\" ({when}) has taken place. {count} student(s) are waiting for you to confirm or reject their hours. Hours only count once confirmed.\n\nConfirm: {link}"],
    ],
];

// Visų laiškų pabaiga.
const MAIL_FOOTER = [
    'lt' => "\n\nVoluntis komanda\n\nŠis laiškas išsiųstas automatiškai iš voluntis.lt.",
    'en' => "\n\nThe Voluntis team\n\nThis email was sent automatically by voluntis.lt.",
];

/**
 * Sukuria laišką iš šablono: grąžina [tema, tekstas].
 * $vars reikšmės įrašomos tik į tekstą; temoje vartotojo teksto nėra.
 * Reikšmė gali būti ir ['lt' => ..., 'en' => ...] (tada imama gavėjo kalba) arba skaičius (valandos).
 */
function render_mail(string $template, string $lang, array $vars): array
{
    $lang = $lang === 'en' ? 'en' : 'lt';
    [$subject, $body] = MAIL_TEMPLATES[$template][$lang];
    $replace = [];
    foreach ($vars as $key => $value) {
        if (is_array($value)) {
            $value = $value[$lang];
        } elseif (is_float($value)) {
            $value = mail_hours($value, $lang);
        }
        $replace['{' . $key . '}'] = (string) $value;
    }
    return [$subject, strtr($body, $replace) . MAIL_FOOTER[$lang]];
}

/** Data ir laikas laiške, pvz. „2026-12-20 10:00“ arba be laiko. */
function mail_when(string $date, ?string $time = null): string
{
    return $time ? $date . ' ' . substr($time, 0, 5) : $date;
}

/** Valandos laiške: „2“, „1,5“ (lietuviškai – kablelis). */
function mail_hours(float $hours, string $lang): string
{
    $text = rtrim(rtrim(number_format($hours, 1, '.', ''), '0'), '.');
    return $lang === 'en' ? $text : str_replace('.', ',', $text);
}
