/** Page publique : accueil, installations, réservation, abonnement, contact. */
import { HomePage } from '@/components/public/HomePage';
import { pageContext } from '@/lib/request';
import { nowInBusinessTz } from '@/lib/time';
import { getOpeningHours } from '@/features/booking/repo';
import { maxHours, minHours, pricePerHour, priceFor } from '@/features/subscriptions/rules';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const { lang } = await pageContext();
  const { today } = nowInBusinessTz();
  let max = minHours();
  try {
    max = maxHours(await getOpeningHours());
  } catch (e) {
    console.error('[home] horaires indisponibles', (e as Error).message);
  }
  return (
    <HomePage
      lang={lang}
      today={today}
      year={Number(today.slice(0, 4))}
      sub={{ min: minHours(), max, perHour: pricePerHour(), minPrice: priceFor(minHours()) }}
    />
  );
}
