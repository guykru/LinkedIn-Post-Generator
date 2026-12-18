import { Themen } from '@/components/themen';
import { ladeVorgaben } from '@/lib/vorgaben';

export default async function ThemenSeite() {
  return <Themen vorgaben={await ladeVorgaben()} />;
}
