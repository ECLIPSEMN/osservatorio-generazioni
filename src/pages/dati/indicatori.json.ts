import { getIndicatori } from '../../lib/data';
export async function GET() {
  const ind = await getIndicatori();
  return new Response(JSON.stringify(ind.map(({ serie_regioni, ...r }) => r)), { headers: { 'Content-Type': 'application/json' } });
}
