import { ausfuehren } from '@/lib/ai/route';
import { schluesselEntfernen, schluesselSetzen } from '@/lib/ai/ablauf';

export function PUT(request: Request) {
  return ausfuehren(request, schluesselSetzen);
}

export function DELETE(request: Request) {
  return ausfuehren(request, (u) => schluesselEntfernen(u));
}
