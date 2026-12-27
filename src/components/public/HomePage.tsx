/**
 * ELITE SOCCER — Page publique (une seule page), rendue côté serveur en HTML.
 * Sections : Accueil · Installations · Réservation · Contact & localisation.
 * Balisage identique à legacy-php/public/index.php : le CSS et le script
 * public/assets/js/main.js sont réutilisés sans changement de design.
 */
import { site } from '@/config/site';
import { isRtl, t, type Lang } from '@/i18n';
import { addDays, formatDmy, formatPrice } from '@/lib/time';

export interface HomePageProps {
  lang: Lang;
  today: string;
  year: number;
  /** Abonnement : heures minimum / maximum et prix par heure hebdomadaire. */
  sub: { min: number; max: number; perHour: number; minPrice: number };
}

const INSTALLATIONS = [
  { slug: 'terrain', img: 'terrain.jpg' },
  { slug: 'cafe', img: 'cafe.jpg' },
  { slug: 'cabines', img: 'cabines.jpg' },
  { slug: 'toilettes', img: 'toilettes.jpg' },
] as const;

const pad2 = (n: number) => String(n).padStart(2, '0');

export function HomePage({ lang, today, year, sub }: HomePageProps) {
  const tt = (key: string, vars?: Record<string, string | number>) => t(lang, key, vars);
  const rtl = isRtl(lang);
  const maxDate = addDays(today, site.daysAhead);
  const whatsapp = site.contact.whatsapp.replace(/\D+/g, '');
  const address = rtl ? site.contact.addressAr || site.contact.address : site.contact.address;
  const otherLang: Lang = rtl ? 'fr' : 'ar';
  const items = INSTALLATIONS.map((i) => ({
    ...i, title: tt(`inst.${i.slug}.title`), tag: tt(`inst.${i.slug}.tag`), text: tt(`inst.${i.slug}.text`),
  }));

  return (
    <>
        {/* ================= En-tête ================= */}
        <header className="site-header" id="top">
          <div className="container header-inner">
            <a href="#top" className="brand" aria-label={tt('nav.home_label')}>
              <img src="/assets/img/favicon.svg" alt="" width={36} height={36} />
              <span>ELITE <strong>SOCCER</strong></span>
            </a>
            <button className="nav-toggle" aria-expanded="false" aria-controls="main-nav" aria-label={tt('nav.menu')}>
              <span></span><span></span><span></span>
            </button>
            <nav id="main-nav" className="main-nav">
              <a href="#top">{tt('nav.home')}</a>
              <a href="#installations">{tt('nav.facilities')}</a>
              <a href="#reservation">{tt('nav.booking')}</a>
              <a href="#contact">{tt('nav.contact')}</a>
              <a href={`?lang=${otherLang}`} className="lang-switch" lang={otherLang} hrefLang={otherLang} title={tt('nav.switch_lang')}>
                {otherLang === 'ar' ? 'العربية' : 'Français'}
              </a>
              <a href="#reservation" className="btn btn-accent btn-sm">{tt('nav.book')}</a>
            </nav>
          </div>
        </header>

        <main>
          {/* ================= Accueil ================= */}
          <section className="hero">
            <div className="hero-pitch" aria-hidden="true"></div>
            <div className="container hero-content">
              <p className="eyebrow reveal">{tt('hero.eyebrow')}</p>
              <h1 className="hero-title reveal">ELITE<br /><span>SOCCER</span></h1>
              <p className="hero-lead reveal">{tt('hero.lead')}</p>
              <div className="hero-actions reveal">
                <a href="#reservation" className="btn btn-accent btn-lg">{tt('hero.book')}</a>
                <a href="#installations" className="btn btn-ghost btn-lg">{tt('hero.discover')}</a>
              </div>
              <div className="hero-links reveal">
                <a href="#contact">{tt('hero.contact')}</a>
                <span aria-hidden="true">·</span>
                <a href={site.contact.mapLink} target="_blank" rel="noopener">{tt('hero.find')}</a>
              </div>
            </div>
          </section>

          {/* ================= Installations ================= */}
          <section className="section" id="installations">
            <div className="container">
              <header className="section-head reveal">
                <p className="eyebrow">{tt('fac.eyebrow')}</p>
                <h2>{tt('fac.title')}</h2>
                <p>{tt('fac.subtitle')}</p>
              </header>

              {/* Carrousel : une installation à la fois (glisser, flèches, points) */}
              <div className="carousel reveal" id="facilities-carousel" role="region" aria-roledescription="carrousel" aria-label={tt('fac.region')}>
                <div className="carousel-progress" aria-hidden="true"><span id="carousel-progress"></span></div>
                <div className="carousel-track" id="carousel-track" tabIndex={0}>
                  {items.map((item, i) => (
                    <article key={item.slug} className="facility" id={`installation-${item.slug}`} role="group" aria-roledescription="diapositive"
                      aria-label={tt('fac.slide', { n: i + 1, total: items.length, title: item.title })}>
                      <div className="facility-media">
                        <img src={`/assets/img/${item.img}`} alt={`${item.title} — ELITE SOCCER`} loading={i === 0 ? 'eager' : 'lazy'} width={800} height={560} />
                      </div>
                      <div className="facility-body">
                        <span className="facility-count">{pad2(i + 1)} / {pad2(items.length)}</span>
                        <span className="facility-tag">{item.tag}</span>
                        <h3>{item.title}</h3>
                        <p>{item.text}</p>
                      </div>
                    </article>
                  ))}
                </div>

                <button type="button" className="carousel-arrow carousel-prev" id="carousel-prev" aria-label={tt('fac.prev')}><span className="chev" aria-hidden="true"></span></button>
                <button type="button" className="carousel-arrow carousel-next" id="carousel-next" aria-label={tt('fac.next')}><span className="chev" aria-hidden="true"></span></button>

                <div className="carousel-dots" role="tablist" aria-label={tt('fac.choose')}>
                  {items.map((item, i) => (
                    <button key={item.slug} type="button" className="carousel-dot" role="tab" data-index={i}
                      aria-selected={i === 0 ? 'true' : 'false'} aria-controls={`installation-${item.slug}`}>{item.title}</button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* ================= Réservation ================= */}
          <section className="section section-dark" id="reservation">
            <div className="container">
              <header className="section-head reveal">
                <p className="eyebrow">{tt('book.eyebrow')}</p>
                <h2>{tt('book.title')}</h2>
                <p>{tt('book.subtitle')}</p>
              </header>

              {/* Réservations du client : affiché uniquement sur l'appareil qui a réservé */}
              <div className="my-bookings" id="my-bookings" hidden>
                <h3>{tt('book.my_title')}</h3>
                <p className="my-bookings-help" id="my-bookings-help"></p>
                <ul className="my-bookings-list" id="my-bookings-list"></ul>
                <p className="form-message" id="my-bookings-message" role="alert" aria-live="assertive"></p>
              </div>

              <div className="booking reveal" id="booking">
                {/* Étape 1 : date */}
                <div className="booking-step">
                  <label className="step-label" htmlFor="booking-date"><span>1</span> {tt('book.step1')}</label>
                  {/* Boîte dessinée par le site + vrai champ date invisible par-dessus :
                      le cadre ne peut pas déborder, quel que soit le téléphone. */}
                  <div className="date-field">
                    <span className="input date-display" dir="ltr" aria-hidden="true">{formatDmy(today)}</span>
                    <input type="date" id="booking-date" className="date-native" dir="ltr" defaultValue={today} min={today} max={maxDate} />
                  </div>
                  <p className="date-label" id="date-label" aria-live="polite"></p>
                </div>

                {/* Étape 2 : créneau */}
                <div className="booking-step">
                  <p className="step-label"><span>2</span> {tt('book.step2')}</p>
                  <ul className="legend" aria-label={tt('book.legend')}>
                    <li><i className="dot dot-free"></i> {tt('book.free')}</li>
                    <li><i className="dot dot-booked"></i> {tt('book.booked')}</li>
                    <li><i className="dot dot-past"></i> {tt('book.past')}</li>
                  </ul>
                  <div className="slots" id="slots" role="radiogroup" aria-label={tt('book.slots_label')} aria-busy="true">
                    <p className="slots-empty">{tt('js.loading')}</p>
                  </div>
                </div>

                {/* Étape 3 : coordonnées */}
                <form className="booking-step booking-form" id="booking-form" noValidate>
                  <p className="step-label"><span>3</span> {tt('book.step3')}</p>
                  <p className="selected-slot" id="selected-slot">{tt('js.none')}</p>

                  <div className="field">
                    <label htmlFor="name">{tt('book.name')}</label>
                    <input className="input" id="name" name="name" autoComplete="name" required maxLength={80} placeholder={tt('book.name_ph')} />
                  </div>
                  <div className="field">
                    <label htmlFor="phone">{tt('book.phone')} <small>{tt('book.phone_hint')}</small></label>
                    <input className="input" id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" required maxLength={20} dir="ltr" placeholder="22 33 44 55" />
                  </div>
                  {/* Champ piège anti-robot : invisible pour les humains */}
                  <div className="hp" aria-hidden="true">
                    <label htmlFor="website">Site web</label>
                    <input id="website" name="website" tabIndex={-1} autoComplete="off" />
                  </div>

                  <p className="form-message" id="form-message" role="alert" aria-live="assertive"></p>
                  <button type="submit" className="btn btn-accent btn-lg btn-block" id="submit-btn" disabled>{tt('js.submit')}</button>
                </form>
              </div>

              {/* Confirmation */}
              <div className="confirmation" id="confirmation" hidden tabIndex={-1}>
                <div className="confirmation-icon" aria-hidden="true">✓</div>
                <h3>{tt('book.confirmed')}</h3>
                <p id="confirmation-text"></p>
                <p className="muted" id="confirmation-cancel-help"></p>
                <p className="muted">{tt('book.arrive')}</p>
                <button type="button" className="btn btn-ghost" id="new-booking">{tt('book.again')}</button>
              </div>

              {site.subscription.enabled && (
                /* Abonnement mensuel : heures par semaine (prix proportionnel), date de
                   début, créneaux hebdomadaires. La demande est validée par le responsable. */
                <div className="subscription reveal" id="abonnement" data-per-hour={sub.perHour} data-whatsapp={whatsapp}>
                  <div className="subscription-top">
                    <div className="subscription-info">
                      <span className="subscription-badge">{tt('sub.badge')}</span>
                      <h3>{tt('sub.title')}</h3>
                      <p>{tt('sub.text')}</p>
                      <ul className="subscription-list">
                        <li>{tt('sub.item_duration')}</li>
                        <li id="sub-hours-item">{tt('sub.item_hours', { hours: sub.min })}</li>
                        <li>{tt('sub.item_fixed')}</li>
                      </ul>
                    </div>
                    <div className="subscription-offer">
                      <p className="subscription-choose" id="sub-choose-label">{tt('sub.choose')}</p>
                      <div className="subscription-stepper" dir="ltr">
                        <button type="button" className="sub-step" id="sub-minus" aria-label={tt('sub.less')} disabled>−</button>
                        <label className="sub-hours-field">
                          <input type="number" id="sub-hours" inputMode="numeric" aria-labelledby="sub-choose-label"
                            defaultValue={sub.min} min={sub.min} max={sub.max} step={1} />
                          <span>{tt('sub.hours_unit')}</span>
                        </label>
                        <button type="button" className="sub-step" id="sub-plus" aria-label={tt('sub.more')}>+</button>
                      </div>
                      <p className="subscription-range">{tt('sub.range', { min: sub.min, max: sub.max })}</p>
                      <p className="subscription-price" aria-live="polite"><strong dir="ltr" id="sub-price">{formatPrice(sub.minPrice)}</strong> <span>{tt('sub.currency')}</span></p>
                      <p className="subscription-per">{tt('sub.per_month')}</p>
                    </div>
                  </div>

                  {/* Demande : date de début, créneaux, coordonnées */}
                  <form className="subscription-form" id="sub-form" noValidate>
                    <div className="sub-field-start">
                      <label className="step-label" htmlFor="sub-start"><span>1</span> {tt('sub.step_start')}</label>
                      <div className="date-field">
                        <span className="input date-display" dir="ltr" aria-hidden="true">{formatDmy(addDays(today, 1))}</span>
                        <input type="date" id="sub-start" className="date-native" dir="ltr" defaultValue={addDays(today, 1)} min={today} max={maxDate} />
                      </div>
                      <p className="date-label" id="sub-period" aria-live="polite"></p>
                    </div>

                    <div className="sub-field-slots">
                      <p className="step-label"><span>2</span> {tt('sub.step_slots')}</p>
                      <p className="sub-grid-help">{tt('sub.grid_help')}</p>
                      <div className="sub-grid-wrap" id="sub-grid" aria-busy="true">
                        <p className="slots-empty">{tt('js.sub_loading')}</p>
                      </div>
                      <p className="sub-count" id="sub-count" aria-live="polite"></p>
                    </div>

                    <div className="sub-field-contact">
                      <p className="step-label"><span>3</span> {tt('sub.step_contact')}</p>
                      <div className="field">
                        <label htmlFor="sub-name">{tt('book.name')}</label>
                        <input className="input" id="sub-name" autoComplete="name" required maxLength={80} placeholder={tt('book.name_ph')} />
                      </div>
                      <div className="field">
                        <label htmlFor="sub-phone">{tt('book.phone')} <small>{tt('book.phone_hint')}</small></label>
                        <input className="input" id="sub-phone" type="tel" inputMode="tel" autoComplete="tel" required maxLength={20} dir="ltr" placeholder="22 33 44 55" />
                      </div>
                      <div className="hp" aria-hidden="true">
                        <label htmlFor="sub-website">Site web</label>
                        <input id="sub-website" tabIndex={-1} autoComplete="off" />
                      </div>
                      <p className="form-message" id="sub-message" role="alert" aria-live="assertive"></p>
                      <button type="submit" className="btn btn-accent btn-lg btn-block" id="sub-submit" disabled>{tt('sub.cta')}</button>
                      <p className="subscription-note">{tt('sub.note')}</p>
                    </div>
                  </form>

                  <div className="confirmation sub-done" id="sub-done" hidden tabIndex={-1}>
                    <div className="confirmation-icon" aria-hidden="true">✓</div>
                    <h3>{tt('sub.done_title')}</h3>
                    <p id="sub-done-text"></p>
                    <ol className="sub-pay-steps">
                      <li>{tt('sub.pay_step1')}</li>
                      <li>{tt('sub.pay_step2')}</li>
                      <li>{tt('sub.pay_step3')}</li>
                    </ol>
                    <a className="btn btn-accent btn-lg sub-pay-btn" id="sub-pay" href={`https://wa.me/${whatsapp}`} target="_blank" rel="noopener">
                      {tt('sub.pay_cta')}
                    </a>
                    <p className="muted">{tt('sub.done_next')}</p>
                    <button type="button" className="btn btn-ghost" id="sub-again">{tt('sub.done_again')}</button>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* ================= Contact & localisation ================= */}
          <section className="section" id="contact">
            <div className="container contact-grid">
              <div className="contact-info reveal">
                <p className="eyebrow">{tt('contact.eyebrow')}</p>
                <h2>{tt('contact.title')}</h2>
                <ul className="contact-list">
                  <li>
                    <span className="contact-label">{tt('contact.address')}</span>
                    {address}
                  </li>
                  <li>
                    <span className="contact-label">{tt('contact.phone')}</span>
                    <a href={`tel:${site.contact.phone.replace(/[^\d+]/g, '')}`} dir="ltr">{site.contact.phone}</a>
                  </li>
                </ul>
                <div className="contact-actions">
                  <a className="btn btn-whatsapp" href={`https://wa.me/${whatsapp}`} target="_blank" rel="noopener">{tt('contact.whatsapp')}</a>
                  <a className="btn btn-outline" href={site.contact.mapLink} target="_blank" rel="noopener">{tt('contact.directions')}</a>
                </div>
              </div>
              <div className="map reveal">
                <iframe src={site.contact.mapEmbed.replace('hl=fr', `hl=${lang}`)} title={tt('contact.map_title')}
                  loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen></iframe>
              </div>
            </div>
          </section>
        </main>

        <footer className="site-footer">
          <div className="container footer-inner">
            <p className="brand brand-footer">ELITE <strong>SOCCER</strong></p>
            <button type="button" className="footer-install" id="footer-install" hidden>{tt('app.footer')}</button>
            <p>{tt('footer.city')} · © {year}</p>
          </div>
        </footer>

        {/* Bandeau « Installer l'application » (affiché par main.js quand c'est possible) */}
        <div className="install-banner" id="install-banner" role="dialog" aria-labelledby="install-title" hidden>
          <img src="/assets/img/app/icon-192.png" alt="" width={52} height={52} />
          <div className="install-text">
            <p className="install-title" id="install-title">{tt('app.title')}</p>
            <p className="install-sub" id="install-sub">{tt('app.sub')}</p>
            {/* Texte de traduction de confiance contenant un peu de HTML (<strong>). */}
            <p className="install-ios" id="install-ios" hidden dangerouslySetInnerHTML={{ __html: tt('app.ios_html') }}></p>
            <p className="install-ios" id="install-menu" hidden dangerouslySetInnerHTML={{ __html: tt('app.menu_html') }}></p>
          </div>
          <button type="button" className="btn btn-accent install-btn" id="install-btn">{tt('app.install')}</button>
          <button type="button" className="install-close" id="install-close" aria-label={tt('app.close')}>×</button>
        </div>

    </>
  );
}
