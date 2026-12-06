export interface PageSeoMetadata {
  title: string;
  description: string;
  canonicalPath: string;
  ogType?: 'website' | 'article';
  ogTitle?: string;
  ogDescription?: string;
  ogImage: string;
  ogImageAlt: string;
  ogImageWidth?: number;
  ogImageHeight?: number;
  twitterCard?: 'summary_large_image' | 'summary';
  twitterTitle?: string;
  twitterDescription?: string;
  twitterImage?: string;
  twitterImageAlt?: string;
  keywords?: string[];
  noindex?: boolean;
  publishedTime?: string;
  modifiedTime?: string;
  breadcrumbs?: Array<{ name: string; url: string }>;
  softwareApp?: {
    name: string;
    description: string;
    category?: string;
    operatingSystem?: string;
  };
}
