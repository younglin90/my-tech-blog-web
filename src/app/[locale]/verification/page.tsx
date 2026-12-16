import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { LOCALES, isLocale, SITE_NAMES, OG_LOCALE, HREFLANG, hreflangAlternates, type Locale } from '@/lib/i18n'
import { SITE_URL } from '@/lib/site'
import { ogFallbackImages } from '@/lib/og'
import { jsonLdHtml, PERSON_ID, ORG_ID, WEBSITE_ID } from '@/lib/jsonld'
import copy from './copy.json'
import results from './results.json'

const related = [
  '2026-04-22-cfd-linear-solvers-krylov',
  '2026-03-28-poiseuille-flow-analytical-solution',
  '2026-05-04-implicit-diffusion-thomas-algorithm',
]
type Props = { params: Promise<{ locale: string }> }
export function generateStaticParams() {
  return LOCALES.map(locale => ({ locale }))
}
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  if (!isLocale(locale)) return {}
  const loc = locale as Locale
  const c = copy[loc]
  const url = `${SITE_URL}/${loc}/verification/`
  return {
    title: c.title,
    description: c.summary,
    alternates: { canonical: url, languages: hreflangAlternates('/verification') },
    openGraph: {
      title: c.title,
      description: c.summary,
      url,
      siteName: SITE_NAMES[loc],
      locale: OG_LOCALE[loc],
      alternateLocale: LOCALES.filter((l) => l !== loc).map((l) => OG_LOCALE[l]),
      type: 'website',
      images: ogFallbackImages(SITE_URL, loc),
    },
    twitter: {
      card: 'summary_large_image',
      title: c.title,
      description: c.summary,
    },
  }
}
export default async function VerificationPage({ params }: Props) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const loc = locale as Locale
  const c = copy[loc]
  const pageUrl = `${SITE_URL}/${loc}/verification/`
  const cases = [
    { id: 'second_derivative_rms', title: c.derivative, body: c.derivativeBody },
    { id: 'trapezoid_absolute', title: c.integration, body: c.integrationBody },
  ]

  const datasetJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Dataset',
    '@id': `${pageUrl}#dataset`,
    name: c.title,
    description: c.summary,
    url: pageUrl,
    inLanguage: HREFLANG[loc],
    isAccessibleForFree: true,
    license: 'https://creativecommons.org/licenses/by/4.0/',
    creator: { '@id': PERSON_ID },
    publisher: { '@id': ORG_ID },
    isPartOf: { '@id': WEBSITE_ID },
    dateModified: '2026-12-10',
    keywords: [
      'CFD verification',
      'grid convergence',
      'order of accuracy',
      'finite difference method',
      'trapezoidal integration',
    ],
    variableMeasured: [
      'intervals',
      'grid spacing (h)',
      'absolute_error',
      'observed_order',
    ],
    distribution: [
      {
        '@type': 'DataDownload',
        name: c.csv,
        encodingFormat: 'text/csv',
        contentUrl: `${SITE_URL}/verification/convergence_results.csv`,
      },
      {
        '@type': 'DataDownload',
        name: c.script,
        encodingFormat: 'text/x-python',
        contentUrl: `${SITE_URL}/verification/convergence_lab.py`,
      },
    ],
  }

  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: SITE_NAMES[loc], item: `${SITE_URL}/${loc}/` },
      { '@type': 'ListItem', position: 2, name: c.title, item: pageUrl },
    ],
  }

  return (
    <article className="space-y-8 leading-relaxed" style={{ color: 'var(--text)' }}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(datasetJsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(breadcrumbJsonLd) }} />
      <header>
        <h1 className="display text-3xl font-bold">{c.title}</h1>
        <p className="mt-3 text-base" style={{ color: 'var(--text-muted)' }}>{c.summary}</p>
        <p className="mt-4">{c.purpose}</p>
      </header>
      {cases.map(item => (
        <section key={item.id} aria-labelledby={item.id}>
          <h2 id={item.id} className="display text-xl font-semibold">{item.title}</h2>
          <p className="my-3">{item.body}</p>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead><tr className="border-b" style={{ borderColor: 'var(--border)' }}>
                <th scope="col" className="p-2 text-left">{c.intervals}</th>
                <th scope="col" className="p-2 text-left">{c.error}</th>
                <th scope="col" className="p-2 text-left">{c.order}</th>
              </tr></thead>
              <tbody>{results.filter(row => row.case === item.id).map(row => (
                <tr key={row.intervals} className="border-b" style={{ borderColor: 'var(--border-soft)' }}>
                  <th scope="row" className="p-2 text-left font-normal">{row.intervals}</th>
                  <td className="p-2 font-mono">{Number(row.absolute_error).toExponential(6)}</td>
                  <td className="p-2 font-mono">{row.observed_order || '—'}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </section>
      ))}
      <section aria-labelledby="reproduce">
        <h2 id="reproduce" className="display text-xl font-semibold">{c.reproduce}</h2>
        <p className="my-3">{c.instructions}</p>
        <pre className="overflow-x-auto rounded-lg border p-4 text-sm" style={{ borderColor: 'var(--border)' }}><code>python convergence_lab.py &gt; convergence_results_local.csv</code></pre>
        <h3 className="mt-4 font-semibold">{c.download}</h3>
        <ul className="mt-2 space-y-2">
          <li><a className="underline" href="/verification/convergence_lab.py" download>{c.script} (.py)</a></li>
          <li><a className="underline" href="/verification/convergence_results.csv" download>{c.csv} (.csv)</a></li>
        </ul>
      </section>
      <section><h2 className="display mb-2 text-xl font-semibold">{c.interpret}</h2><p>{c.interpretBody}</p></section>
      <section><h2 className="display mb-2 text-xl font-semibold">{c.exercise}</h2><p>{c.exerciseBody}</p></section>
      <p className="text-sm" style={{ color: 'var(--text-muted)' }}>{c.scope}</p>
      <section><h2 className="display mb-3 text-xl font-semibold">{c.related}</h2><ul className="space-y-2">
        {related.map((slug, i) => <li key={slug}><Link className="underline" href={`/${locale}/posts/${slug}/`}>{c.relatedLinks[i]}</Link></li>)}
      </ul></section>
    </article>
  )
}
