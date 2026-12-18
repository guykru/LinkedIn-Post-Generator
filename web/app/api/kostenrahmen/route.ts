import { ausfuehren } from '@/lib/ai/route';
import { kostenrahmenSetzen } from '@/lib/ai/ablauf';

export function PUT(request: Request) {
  return ausfuehren(request, kostenrahmenSetzen);
}
