/**
 * Notifications gratuites (Web Push) : le responsable les active sur son
 * téléphone. Le bouton est piloté par public/assets/js/admin-push.js.
 */
export function PushCard({ vapidPublicKey, csrf }: { vapidPublicKey: string; csrf: string }) {
  return (
    <section className="card" id="push-card" data-vapid={vapidPublicKey} data-csrf={csrf}>
      <div className="card-head">
        <h2>Notifications sur ce téléphone</h2>
      </div>
      <p className="muted" id="push-status">
        {vapidPublicKey
          ? 'Recevez une alerte à chaque nouvelle réservation, annulation ou demande d’abonnement.'
          : 'Notifications non configurées (clés VAPID manquantes, voir le README).'}
      </p>
      <p className="muted small" id="push-ios-help" hidden>
        Sur iPhone : ajoutez d’abord cette page à l’écran d’accueil (Partager → « Sur l’écran d’accueil »), ouvrez-la depuis l’icône, puis activez les notifications.
      </p>
      {vapidPublicKey && (
        <div className="form-actions">
          <button type="button" className="btn btn-primary" id="push-enable" hidden>Activer les notifications</button>
          <button type="button" className="btn btn-light" id="push-disable" hidden>Désactiver sur ce téléphone</button>
        </div>
      )}
    </section>
  );
}
