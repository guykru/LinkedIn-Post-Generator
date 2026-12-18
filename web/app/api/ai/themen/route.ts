import { ausfuehren } from '@/lib/ai/route';
import { themen } from '@/lib/ai/ablauf';

export const maxDuration = 120;

export function POST(request: Request) {
  return ausfuehren(request, themen);
}
