import { ausfuehren } from '@/lib/ai/route';
import { limitSetzen } from '@/lib/ai/ablauf';

export function PUT(request: Request) {
  return ausfuehren(request, limitSetzen);
}
