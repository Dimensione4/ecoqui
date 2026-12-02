import { serializeJsonLd } from '@/lib/seo/json-ld';

/** Dati strutturati schema.org. L'unico uso di dangerouslySetInnerHTML del progetto, con serializzazione sicura. */
export function JsonLd({ data }: { data: unknown }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}
    />
  );
}
