<?php
/**
 * Client minimal pour WhatsApp Business Cloud API (Meta).
 * Documentation : https://developers.facebook.com/docs/whatsapp/cloud-api
 *
 * Envoie au responsable les notifications : nouvelle réservation, annulation,
 * demande d'abonnement.
 * Utilise cURL si disponible, sinon les flux HTTP natifs de PHP.
 */

declare(strict_types=1);

final class WhatsApp
{
    /**
     * Notifie le responsable d'une nouvelle réservation.
     *
     * @return string statut à enregistrer : sent | failed | disabled
     */
    public static function notifyNewReservation(string $name, string $phone, string $dateYmd, string $time): string
    {
        return self::notifyOwner(
            'Nouvelle réservation ELITE SOCCER',
            (string) config('whatsapp.template_name', 'nouvelle_reservation'),
            $name, $phone, $dateYmd, $time
        );
    }

    /** Notifie le responsable qu'un client a annulé sa réservation. */
    public static function notifyCancellation(string $name, string $phone, string $dateYmd, string $time): string
    {
        return self::notifyOwner(
            'Réservation ANNULÉE par le client',
            (string) config('whatsapp.cancel_template_name', 'annulation_reservation'),
            $name, $phone, $dateYmd, $time
        );
    }

    /**
     * Notifie le responsable d'une nouvelle demande d'abonnement.
     * Modèle Meta « demande_abonnement » à 5 variables : {{1}} nom, {{2}} tél,
     * {{3}} formule (heures + prix), {{4}} date de début, {{5}} créneaux.
     */
    public static function notifySubscriptionRequest(array $sub): string
    {
        $phoneLabel = format_phone($sub['phone']);
        $formula = $sub['hours_per_week'] . ' h/semaine – ' . number_format((int) $sub['price'], 0, ',', ' ') . ' MRU/mois';
        $startLabel = format_date_fr($sub['start_date']);
        $slotsLabel = implode(', ', array_map(
            static fn(array $s) => weekday_name($s['weekday']) . ' ' . $s['time'],
            $sub['slots']
        ));
        $text = "*Nouvelle demande d'ABONNEMENT ELITE SOCCER*\nClient : {$sub['name']}\nTéléphone : {$phoneLabel}\n"
            . "Formule : {$formula}\nDébut : {$startLabel} (4 semaines)\nCréneaux : {$slotsLabel}\n"
            . 'À valider dans l’espace admin après paiement.';

        return self::send(
            $text,
            (string) config('whatsapp.subscription_template_name', 'demande_abonnement'),
            [$sub['name'], $phoneLabel, $formula, $startLabel, $slotsLabel]
        );
    }

    /**
     * Envoie au responsable un message « titre + client, téléphone, date, heure ».
     */
    private static function notifyOwner(
        string $title,
        string $templateName,
        string $name,
        string $phone,
        string $dateYmd,
        string $time
    ): string {
        $dateLabel = format_date_fr($dateYmd);
        $phoneLabel = format_phone($phone);
        $text = "*{$title}*\nClient : {$name}\nTéléphone : {$phoneLabel}\nDate : {$dateLabel}\nHeure : {$time}";

        // Modèle approuvé à 4 variables : {{1}} nom, {{2}} tél, {{3}} date, {{4}} heure.
        return self::send($text, $templateName, [$name, $phoneLabel, $dateLabel, $time]);
    }

    /**
     * Envoie un message au responsable via le fournisseur configuré :
     * CallMeBot (texte), ou Meta en mode « text » (fenêtre de 24 h) ou
     * « template » (modèle approuvé, avec $params comme variables).
     *
     * @return string sent | failed | disabled
     */
    private static function send(string $text, string $templateName, array $params): string
    {
        $cfg = config('whatsapp', []);
        if (empty($cfg['enabled'])) {
            return 'disabled';
        }

        if (($cfg['provider'] ?? 'meta') === 'callmebot') {
            return self::sendViaCallMeBot($cfg, $text);
        }

        if (empty($cfg['phone_number_id']) || empty($cfg['access_token'])) {
            return 'disabled';
        }

        if (($cfg['mode'] ?? 'template') === 'text') {
            $payload = [
                'messaging_product' => 'whatsapp',
                'to'   => $cfg['owner_number'],
                'type' => 'text',
                'text' => ['body' => $text],
            ];
        } else {
            $payload = [
                'messaging_product' => 'whatsapp',
                'to'       => $cfg['owner_number'],
                'type'     => 'template',
                'template' => [
                    'name'       => $templateName,
                    'language'   => ['code' => $cfg['template_lang'] ?? 'fr'],
                    'components' => [[
                        'type'       => 'body',
                        'parameters' => array_map(
                            static fn($p) => ['type' => 'text', 'text' => (string) $p],
                            $params
                        ),
                    ]],
                ],
            ];
        }

        $url = sprintf(
            'https://graph.facebook.com/%s/%s/messages',
            rawurlencode($cfg['api_version'] ?? 'v22.0'),
            rawurlencode((string) $cfg['phone_number_id'])
        );

        [$status, $body] = self::post($url, $payload, (string) $cfg['access_token']);

        if ($status >= 200 && $status < 300) {
            return 'sent';
        }

        // On journalise sans le jeton d'accès.
        error_log(sprintf('[WhatsApp] échec HTTP %d : %s', $status, substr((string) $body, 0, 500)));
        return 'failed';
    }

    /**
     * CallMeBot (https://www.callmebot.com) : service gratuit, usage personnel,
     * qui envoie un WhatsApp au numéro ayant activé la clé API.
     */
    private static function sendViaCallMeBot(array $cfg, string $text): string
    {
        if (empty($cfg['callmebot_apikey']) || empty($cfg['owner_number'])) {
            return 'disabled';
        }

        $url = 'https://api.callmebot.com/whatsapp.php?' . http_build_query([
            'phone'  => '+' . $cfg['owner_number'],
            'text'   => $text,
            'apikey' => $cfg['callmebot_apikey'],
        ], '', '&', PHP_QUERY_RFC3986);

        [$status, $body] = self::get($url);

        // CallMeBot répond 200 même en cas d'erreur : on vérifie le contenu.
        if ($status === 200 && stripos((string) $body, 'error') === false) {
            return 'sent';
        }
        error_log(sprintf('[WhatsApp/CallMeBot] échec HTTP %d : %s', $status, substr(strip_tags((string) $body), 0, 300)));
        return 'failed';
    }

    /** Requête GET simple. @return array{0:int,1:string|false} */
    private static function get(string $url): array
    {
        if (function_exists('curl_init')) {
            $ch = curl_init($url);
            curl_setopt_array($ch, [
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_CONNECTTIMEOUT => 5,
                CURLOPT_TIMEOUT        => 15,
            ]);
            $body = curl_exec($ch);
            return [(int) curl_getinfo($ch, CURLINFO_HTTP_CODE), $body];
        }

        $context = stream_context_create(['http' => ['timeout' => 15, 'ignore_errors' => true]]);
        $body = @file_get_contents($url, false, $context);
        $status = 0;
        foreach ($http_response_header ?? [] as $line) {
            if (preg_match('#^HTTP/\S+\s+(\d{3})#', $line, $m)) {
                $status = (int) $m[1];
            }
        }
        return [$status, $body];
    }

    /**
     * Requête POST JSON avec authentification Bearer.
     *
     * @return array{0:int,1:string|false} [code HTTP, corps de réponse]
     */
    private static function post(string $url, array $payload, string $token): array
    {
        $json = json_encode($payload, JSON_UNESCAPED_UNICODE);
        $headers = [
            'Authorization: Bearer ' . $token,
            'Content-Type: application/json',
        ];

        if (function_exists('curl_init')) {
            $ch = curl_init($url);
            curl_setopt_array($ch, [
                CURLOPT_POST           => true,
                CURLOPT_POSTFIELDS     => $json,
                CURLOPT_HTTPHEADER     => $headers,
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_CONNECTTIMEOUT => 5,
                CURLOPT_TIMEOUT        => 10,
            ]);
            $body = curl_exec($ch);
            $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
            if ($body === false) {
                error_log('[WhatsApp] cURL : ' . curl_error($ch));
            }
            return [$status, $body];
        }

        $context = stream_context_create(['http' => [
            'method'        => 'POST',
            'header'        => implode("\r\n", $headers),
            'content'       => $json,
            'timeout'       => 10,
            'ignore_errors' => true, // récupérer le corps même en cas d'erreur HTTP
        ]]);
        $body = @file_get_contents($url, false, $context);
        $status = 0;
        foreach ($http_response_header ?? [] as $line) {
            if (preg_match('#^HTTP/\S+\s+(\d{3})#', $line, $m)) {
                $status = (int) $m[1];
            }
        }
        return [$status, $body];
    }
}
