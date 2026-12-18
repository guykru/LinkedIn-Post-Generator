import { ausfuehren } from '@/lib/ai/route';
import { antworten } from '@/lib/ai/ablauf';

export const maxDuration = 300;

export function POST(request: Request) {
  return ausfuehren(request, antworten);
}
