import { Generator } from '@/components/generator';
import { ladeVorgaben } from '@/lib/vorgaben';

export default async function NeuerPost() {
  return <Generator vorgaben={await ladeVorgaben()} />;
}
