<?php
/**
 * ELITE SOCCER — Page publique (une seule page)
 * Sections : Accueil · Installations · Réservation · Contact & localisation
 */

declare(strict_types=1);

require dirname(__DIR__) . '/src/bootstrap.php';

/**
 * Les quatre installations : une photo et une description chacune
 * (textes dans src/lang/fr.php et src/lang/ar.php).
 * Déposez vos photos dans public/assets/img/ sous les noms indiqués
 * (terrain.jpg, cafe.jpg…). Tant qu'une photo manque, une illustration
 * de remplacement (.svg) est affichée.
 */
$installations = [];
foreach (['terrain', 'cafe', 'cabines', 'toilettes'] as $slug) {
    $installations[] = [
        'slug'  => $slug,
        'title' => t("inst.{$slug}.title"),
        'tag'   => t("inst.{$slug}.tag"),
        'text'  => t("inst.{$slug}.text"),
    ];
}

/** Chemin de la photo : la .jpg si présente, sinon l'illustration .svg. */
function installation_image(string $slug): string
{
    foreach (['jpg', 'jpeg', 'webp', 'png'] as $ext) {
        if (is_file(__DIR__ . "/assets/img/{$slug}.{$ext}")) {
            return "assets/img/{$slug}.{$ext}";
        }
    }
    return "assets/img/{$slug}.svg";
}

$today = new DateTimeImmutable('today');
$maxDate = $today->modify('+' . (int) config('app.days_ahead', 30) . ' days');
$whatsapp = preg_replace('/\D+/', '', (string) config('contact.whatsapp'));
$address = is_rtl() ? (config('contact.address_ar') ?: config('contact.address')) : config('contact.address');
$otherLang = is_rtl() ? 'fr' : 'ar';
?>
<!DOCTYPE html>
<html lang="<?= e(lang()) ?>" dir="<?= is_rtl() ? 'rtl' : 'ltr' ?>">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title><?= e(t('meta.title')) ?></title>
    <meta name="description" content="<?= e(t('meta.description')) ?>">
    <meta name="theme-color" content="#062a1f">
    <!-- Application installable (PWA) -->
    <link rel="manifest" href="manifest.webmanifest">
    <link rel="apple-touch-icon" href="assets/img/app/apple-touch-icon.png">
    <meta name="apple-mobile-web-app-capable" content="yes">
    <meta name="mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-title" content="Elite Soccer">
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
    <meta name="csrf-token" content="<?= e(csrf_token()) ?>">
    <link rel="icon" href="assets/img/favicon.svg" type="image/svg+xml">
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Inter:wght@400;500;600;700<?= is_rtl() ? '&family=Cairo:wght@400;600;700;800' : '' ?>&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="assets/css/style.css">
</head>
<body>

<!-- ================= En-tête ================= -->
<header class="site-header" id="top">
    <div class="container header-inner">
        <a href="#top" class="brand" aria-label="<?= e(t('nav.home_label')) ?>">
            <img src="assets/img/favicon.svg" alt="" width="36" height="36">
            <span>ELITE <strong>SOCCER</strong></span>
        </a>
        <button class="nav-toggle" aria-expanded="false" aria-controls="main-nav" aria-label="<?= e(t('nav.menu')) ?>">
            <span></span><span></span><span></span>
        </button>
        <nav id="main-nav" class="main-nav">
            <a href="#top"><?= e(t('nav.home')) ?></a>
            <a href="#installations"><?= e(t('nav.facilities')) ?></a>
            <a href="#reservation"><?= e(t('nav.booking')) ?></a>
            <a href="#contact"><?= e(t('nav.contact')) ?></a>
            <a href="?lang=<?= e($otherLang) ?>" class="lang-switch" lang="<?= e($otherLang) ?>" hreflang="<?= e($otherLang) ?>" title="<?= e(t('nav.switch_lang')) ?>"><?= $otherLang === 'ar' ? 'العربية' : 'Français' ?></a>
            <a href="#reservation" class="btn btn-accent btn-sm"><?= e(t('nav.book')) ?></a>
        </nav>
    </div>
</header>

<main>

<!-- ================= Accueil ================= -->
<section class="hero">
    <div class="hero-pitch" aria-hidden="true"></div>
    <div class="container hero-content">
        <p class="eyebrow reveal"><?= e(t('hero.eyebrow')) ?></p>
        <h1 class="hero-title reveal">ELITE<br><span>SOCCER</span></h1>
        <p class="hero-lead reveal"><?= e(t('hero.lead')) ?></p>
        <div class="hero-actions reveal">
            <a href="#reservation" class="btn btn-accent btn-lg"><?= e(t('hero.book')) ?></a>
            <a href="#installations" class="btn btn-ghost btn-lg"><?= e(t('hero.discover')) ?></a>
        </div>
        <div class="hero-links reveal">
            <a href="#contact"><?= e(t('hero.contact')) ?></a>
            <span aria-hidden="true">·</span>
            <a href="<?= e(config('contact.map_link')) ?>" target="_blank" rel="noopener"><?= e(t('hero.find')) ?></a>
        </div>
    </div>
</section>

<!-- ================= Installations ================= -->
<section class="section" id="installations">
    <div class="container">
        <header class="section-head reveal">
            <p class="eyebrow"><?= e(t('fac.eyebrow')) ?></p>
            <h2><?= e(t('fac.title')) ?></h2>
            <p><?= e(t('fac.subtitle')) ?></p>
        </header>

        <!-- Carrousel : une installation à la fois (glisser, flèches, points) -->
        <div class="carousel reveal" id="facilities-carousel" role="region" aria-roledescription="carrousel" aria-label="<?= e(t('fac.region')) ?>">
            <div class="carousel-progress" aria-hidden="true"><span id="carousel-progress"></span></div>
            <div class="carousel-track" id="carousel-track" tabindex="0">
                <?php foreach ($installations as $i => $item): ?>
                    <article class="facility" id="installation-<?= e($item['slug']) ?>"
                             role="group" aria-roledescription="diapositive"
                             aria-label="<?= e(t('fac.slide', ['n' => $i + 1, 'total' => count($installations), 'title' => $item['title']])) ?>">
                        <div class="facility-media">
                            <img src="<?= e(installation_image($item['slug'])) ?>"
                                 alt="<?= e($item['title']) ?> — ELITE SOCCER"
                                 loading="<?= $i === 0 ? 'eager' : 'lazy' ?>" width="800" height="560">
                        </div>
                        <div class="facility-body">
                            <span class="facility-count"><?= sprintf('%02d', $i + 1) ?> / <?= sprintf('%02d', count($installations)) ?></span>
                            <span class="facility-tag"><?= e($item['tag']) ?></span>
                            <h3><?= e($item['title']) ?></h3>
                            <p><?= e($item['text']) ?></p>
                        </div>
                    </article>
                <?php endforeach; ?>
            </div>

            <button type="button" class="carousel-arrow carousel-prev" id="carousel-prev" aria-label="<?= e(t('fac.prev')) ?>"><span class="chev" aria-hidden="true"></span></button>
            <button type="button" class="carousel-arrow carousel-next" id="carousel-next" aria-label="<?= e(t('fac.next')) ?>"><span class="chev" aria-hidden="true"></span></button>

            <div class="carousel-dots" role="tablist" aria-label="<?= e(t('fac.choose')) ?>">
                <?php foreach ($installations as $i => $item): ?>
                    <button type="button" class="carousel-dot" role="tab" data-index="<?= $i ?>"
                            aria-selected="<?= $i === 0 ? 'true' : 'false' ?>"
                            aria-controls="installation-<?= e($item['slug']) ?>"><?= e($item['title']) ?></button>
                <?php endforeach; ?>
            </div>
        </div>
    </div>
</section>

<!-- ================= Réservation ================= -->
<section class="section section-dark" id="reservation">
    <div class="container">
        <header class="section-head reveal">
            <p class="eyebrow"><?= e(t('book.eyebrow')) ?></p>
            <h2><?= e(t('book.title')) ?></h2>
            <p><?= e(t('book.subtitle')) ?></p>
        </header>

        <!-- Réservations du client : affiché uniquement sur l'appareil qui a réservé -->
        <div class="my-bookings" id="my-bookings" hidden>
            <h3><?= e(t('book.my_title')) ?></h3>
            <p class="my-bookings-help" id="my-bookings-help"></p>
            <ul class="my-bookings-list" id="my-bookings-list"></ul>
            <p class="form-message" id="my-bookings-message" role="alert" aria-live="assertive"></p>
        </div>

        <div class="booking reveal" id="booking">
            <!-- Étape 1 : date -->
            <div class="booking-step">
                <label class="step-label" for="booking-date"><span>1</span> <?= e(t('book.step1')) ?></label>
                <input type="date" id="booking-date" class="input" dir="ltr"
                       value="<?= e($today->format('Y-m-d')) ?>"
                       min="<?= e($today->format('Y-m-d')) ?>"
                       max="<?= e($maxDate->format('Y-m-d')) ?>">
                <p class="date-label" id="date-label" aria-live="polite"></p>
            </div>

            <!-- Étape 2 : créneau -->
            <div class="booking-step">
                <p class="step-label"><span>2</span> <?= e(t('book.step2')) ?></p>
                <ul class="legend" aria-label="<?= e(t('book.legend')) ?>">
                    <li><i class="dot dot-free"></i> <?= e(t('book.free')) ?></li>
                    <li><i class="dot dot-booked"></i> <?= e(t('book.booked')) ?></li>
                    <li><i class="dot dot-past"></i> <?= e(t('book.past')) ?></li>
                </ul>
                <div class="slots" id="slots" role="radiogroup" aria-label="<?= e(t('book.slots_label')) ?>" aria-busy="true">
                    <p class="slots-empty"><?= e(t('js.loading')) ?></p>
                </div>
            </div>

            <!-- Étape 3 : coordonnées -->
            <form class="booking-step booking-form" id="booking-form" novalidate>
                <p class="step-label"><span>3</span> <?= e(t('book.step3')) ?></p>
                <p class="selected-slot" id="selected-slot"><?= e(t('js.none')) ?></p>

                <div class="field">
                    <label for="name"><?= e(t('book.name')) ?></label>
                    <input class="input" id="name" name="name" autocomplete="name" required maxlength="80" placeholder="<?= e(t('book.name_ph')) ?>">
                </div>
                <div class="field">
                    <label for="phone"><?= e(t('book.phone')) ?> <small><?= e(t('book.phone_hint')) ?></small></label>
                    <input class="input" id="phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" required maxlength="20" dir="ltr" placeholder="22 33 44 55">
                </div>
                <!-- Champ piège anti-robot : invisible pour les humains -->
                <div class="hp" aria-hidden="true">
                    <label for="website">Site web</label>
                    <input id="website" name="website" tabindex="-1" autocomplete="off">
                </div>

                <p class="form-message" id="form-message" role="alert" aria-live="assertive"></p>
                <button type="submit" class="btn btn-accent btn-lg btn-block" id="submit-btn" disabled><?= e(t('js.submit')) ?></button>
            </form>
        </div>

        <!-- Confirmation -->
        <div class="confirmation" id="confirmation" hidden tabindex="-1">
            <div class="confirmation-icon" aria-hidden="true">✓</div>
            <h3><?= e(t('book.confirmed')) ?></h3>
            <p id="confirmation-text"></p>
            <p class="muted" id="confirmation-cancel-help"></p>
            <p class="muted"><?= e(t('book.arrive')) ?></p>
            <button type="button" class="btn btn-ghost" id="new-booking"><?= e(t('book.again')) ?></button>
        </div>

        <?php if (config('subscription.enabled', false)): ?>
            <?php
            // Abonnement mensuel : heures par semaine (prix proportionnel), date de
            // début, créneaux hebdomadaires. La demande est validée par le responsable.
            $subMin = Subscription::minHours();
            $subMax = Subscription::maxHours();
            $subPrice = number_format(Subscription::priceFor($subMin), 0, ',', ' ');
            ?>
            <!-- Abonnement mensuel -->
            <div class="subscription reveal" id="abonnement" data-per-hour="<?= Subscription::pricePerHour() ?>" data-whatsapp="<?= e($whatsapp) ?>">
                <div class="subscription-top">
                    <div class="subscription-info">
                        <span class="subscription-badge"><?= e(t('sub.badge')) ?></span>
                        <h3><?= e(t('sub.title')) ?></h3>
                        <p><?= e(t('sub.text')) ?></p>
                        <ul class="subscription-list">
                            <li><?= e(t('sub.item_duration')) ?></li>
                            <li id="sub-hours-item"><?= e(t('sub.item_hours', ['hours' => $subMin])) ?></li>
                            <li><?= e(t('sub.item_fixed')) ?></li>
                        </ul>
                    </div>
                    <div class="subscription-offer">
                        <p class="subscription-choose" id="sub-choose-label"><?= e(t('sub.choose')) ?></p>
                        <div class="subscription-stepper" dir="ltr">
                            <button type="button" class="sub-step" id="sub-minus" aria-label="<?= e(t('sub.less')) ?>" disabled>−</button>
                            <label class="sub-hours-field">
                                <input type="number" id="sub-hours" inputmode="numeric" aria-labelledby="sub-choose-label"
                                       value="<?= $subMin ?>" min="<?= $subMin ?>" max="<?= $subMax ?>" step="1">
                                <span><?= e(t('sub.hours_unit')) ?></span>
                            </label>
                            <button type="button" class="sub-step" id="sub-plus" aria-label="<?= e(t('sub.more')) ?>">+</button>
                        </div>
                        <p class="subscription-range"><?= e(t('sub.range', ['min' => $subMin, 'max' => $subMax])) ?></p>
                        <p class="subscription-price" aria-live="polite"><strong dir="ltr" id="sub-price"><?= e($subPrice) ?></strong> <span><?= e(t('sub.currency')) ?></span></p>
                        <p class="subscription-per"><?= e(t('sub.per_month')) ?></p>
                    </div>
                </div>

                <!-- Demande : date de début, créneaux, coordonnées -->
                <form class="subscription-form" id="sub-form" novalidate>
                    <div class="sub-field-start">
                        <label class="step-label" for="sub-start"><span>1</span> <?= e(t('sub.step_start')) ?></label>
                        <input type="date" id="sub-start" class="input" dir="ltr"
                               value="<?= e($today->modify('+1 day')->format('Y-m-d')) ?>"
                               min="<?= e($today->format('Y-m-d')) ?>" max="<?= e($maxDate->format('Y-m-d')) ?>">
                        <p class="date-label" id="sub-period" aria-live="polite"></p>
                    </div>

                    <div class="sub-field-slots">
                        <p class="step-label"><span>2</span> <?= e(t('sub.step_slots')) ?></p>
                        <p class="sub-grid-help"><?= e(t('sub.grid_help')) ?></p>
                        <div class="sub-grid-wrap" id="sub-grid" aria-busy="true">
                            <p class="slots-empty"><?= e(t('js.sub_loading')) ?></p>
                        </div>
                        <p class="sub-count" id="sub-count" aria-live="polite"></p>
                    </div>

                    <div class="sub-field-contact">
                        <p class="step-label"><span>3</span> <?= e(t('sub.step_contact')) ?></p>
                        <div class="field">
                            <label for="sub-name"><?= e(t('book.name')) ?></label>
                            <input class="input" id="sub-name" autocomplete="name" required maxlength="80" placeholder="<?= e(t('book.name_ph')) ?>">
                        </div>
                        <div class="field">
                            <label for="sub-phone"><?= e(t('book.phone')) ?> <small><?= e(t('book.phone_hint')) ?></small></label>
                            <input class="input" id="sub-phone" type="tel" inputmode="tel" autocomplete="tel" required maxlength="20" dir="ltr" placeholder="22 33 44 55">
                        </div>
                        <div class="hp" aria-hidden="true">
                            <label for="sub-website">Site web</label>
                            <input id="sub-website" tabindex="-1" autocomplete="off">
                        </div>
                        <p class="form-message" id="sub-message" role="alert" aria-live="assertive"></p>
                        <button type="submit" class="btn btn-accent btn-lg btn-block" id="sub-submit" disabled><?= e(t('sub.cta')) ?></button>
                        <p class="subscription-note"><?= e(t('sub.note')) ?></p>
                    </div>
                </form>

                <div class="confirmation sub-done" id="sub-done" hidden tabindex="-1">
                    <div class="confirmation-icon" aria-hidden="true">✓</div>
                    <h3><?= e(t('sub.done_title')) ?></h3>
                    <p id="sub-done-text"></p>
                    <ol class="sub-pay-steps">
                        <li><?= e(t('sub.pay_step1')) ?></li>
                        <li><?= e(t('sub.pay_step2')) ?></li>
                        <li><?= e(t('sub.pay_step3')) ?></li>
                    </ol>
                    <a class="btn btn-accent btn-lg sub-pay-btn" id="sub-pay" href="https://wa.me/<?= e($whatsapp) ?>" target="_blank" rel="noopener">
                        <?= e(t('sub.pay_cta')) ?>
                    </a>
                    <p class="muted"><?= e(t('sub.done_next')) ?></p>
                    <button type="button" class="btn btn-ghost" id="sub-again"><?= e(t('sub.done_again')) ?></button>
                </div>
            </div>
        <?php endif; ?>

    </div>
</section>

<!-- ================= Contact & localisation ================= -->
<section class="section" id="contact">
    <div class="container contact-grid">
        <div class="contact-info reveal">
            <p class="eyebrow"><?= e(t('contact.eyebrow')) ?></p>
            <h2><?= e(t('contact.title')) ?></h2>
            <ul class="contact-list">
                <li>
                    <span class="contact-label"><?= e(t('contact.address')) ?></span>
                    <?= e($address) ?>
                </li>
                <li>
                    <span class="contact-label"><?= e(t('contact.phone')) ?></span>
                    <a href="tel:<?= e(preg_replace('/[^\d+]/', '', (string) config('contact.phone'))) ?>" dir="ltr"><?= e(config('contact.phone')) ?></a>
                </li>
            </ul>
            <div class="contact-actions">
                <a class="btn btn-whatsapp" href="https://wa.me/<?= e($whatsapp) ?>" target="_blank" rel="noopener"><?= e(t('contact.whatsapp')) ?></a>
                <a class="btn btn-outline" href="<?= e(config('contact.map_link')) ?>" target="_blank" rel="noopener"><?= e(t('contact.directions')) ?></a>
            </div>
        </div>
        <div class="map reveal">
            <iframe src="<?= e(str_replace('hl=fr', 'hl=' . lang(), (string) config('contact.map_embed'))) ?>" title="<?= e(t('contact.map_title')) ?>"
                    loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe>
        </div>
    </div>
</section>

</main>

<footer class="site-footer">
    <div class="container footer-inner">
        <p class="brand brand-footer">ELITE <strong>SOCCER</strong></p>
        <button type="button" class="footer-install" id="footer-install" hidden><?= e(t('app.footer')) ?></button>
        <p><?= e(t('footer.city')) ?> · © <?= date('Y') ?></p>
    </div>
</footer>

<!-- Bandeau « Installer l'application » (affiché par main.js quand c'est possible) -->
<div class="install-banner" id="install-banner" role="dialog" aria-labelledby="install-title" hidden>
    <img src="assets/img/app/icon-192.png" alt="" width="52" height="52">
    <div class="install-text">
        <p class="install-title" id="install-title"><?= e(t('app.title')) ?></p>
        <p class="install-sub" id="install-sub"><?= e(t('app.sub')) ?></p>
        <p class="install-ios" id="install-ios" hidden><?= t('app.ios_html') ?></p>
    </div>
    <button type="button" class="btn btn-accent install-btn" id="install-btn"><?= e(t('app.install')) ?></button>
    <button type="button" class="install-close" id="install-close" aria-label="<?= e(t('app.close')) ?>">×</button>
</div>

<!-- Textes de l'interface pour main.js (données, non exécutées) -->
<script type="application/json" id="i18n"><?= json_encode(js_translations(), JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP) ?></script>
<script src="assets/js/main.js" defer></script>
</body>
</html>
