import { ausfuehren } from '@/lib/ai/route';
import { wochenstart } from '@/lib/ai/ablauf';

export const maxDuration = 300;

export function POST(request: Request) {
  return ausfuehren(request, wochenstart);
}
