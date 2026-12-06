import { SITE_URL, SITE_NAME, organizationSchema } from './site';
import type { FAQItem } from '../../lib/data/faqs';

export function buildSoftwareApplicationSchema(tool: {
  name: string;
  description: string;
  url: string;
  category?: string;
  features?: string[];
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    'name': tool.name,
    'url': tool.url,
    'description': tool.description,
    'applicationCategory': tool.category || 'UtilitiesApplication',
    'operatingSystem': 'Any Web Browser (Chrome, Safari, Firefox, Edge, Opera)',
    'browserRequirements': 'Requires JavaScript. Requires HTML5 File API.',
    'offers': {
      '@type': 'Offer',
      'price': '0',
      'priceCurrency': 'USD'
    },
    ...(tool.features && tool.features.length > 0 ? { 'featureList': tool.features } : {})
  };
}

export function buildFaqSchema(faqs: FAQItem[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    'mainEntity': faqs.map((f) => ({
      '@type': 'Question',
      'name': f.q,
      'acceptedAnswer': {
        '@type': 'Answer',
        'text': f.a
      }
    }))
  };
}

export function buildBreadcrumbSchema(items: Array<{ name: string; url: string }>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    'itemListElement': items.map((item, index) => ({
      '@type': 'ListItem',
      'position': index + 1,
      'name': item.name,
      'item': item.url.startsWith('http') ? item.url : `${SITE_URL}${item.url}`
    }))
  };
}

export function buildArticleSchema(article: {
  title: string;
  description: string;
  url: string;
  publishedTime: string;
  modifiedTime: string;
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    'headline': article.title,
    'description': article.description,
    'url': article.url,
    'mainEntityOfPage': {
      '@type': 'WebPage',
      '@id': article.url
    },
    'author': {
      '@type': 'Organization',
      'name': 'EXIF Remover Online Editorial Team',
      'url': SITE_URL
    },
    'publisher': organizationSchema,
    'datePublished': article.publishedTime,
    'dateModified': article.modifiedTime
  };
}
