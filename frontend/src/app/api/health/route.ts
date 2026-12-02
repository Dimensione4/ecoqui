/** Controllo di salute leggero (HEALTHCHECK del container, monitoraggio): nessuna dipendenza esterna. */
export const dynamic = 'force-dynamic';

export function GET() {
  return Response.json({ status: 'ok' }, { headers: { 'Cache-Control': 'no-store' } });
}
