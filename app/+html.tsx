import { ScrollViewStyleReset } from "expo-router/html";
import type { PropsWithChildren } from "react";

export default function Root({ children }: PropsWithChildren) {
  const websiteStructuredData = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "Nasara",
    alternateName: [
      "Nasara Ghana",
      "Nasara Africa",
    ],
    url: "https://nasaraapp.vercel.app/",
    description:
      "Africa's Digital Business Ecosystem. Discover products, businesses, farmers, services and opportunities across Ghana.",
    inLanguage: "en",
  };

  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />

        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, viewport-fit=cover"
        />

        {/* PRIMARY SEO TITLE */}
        <title>
          Nasara – Africa's Digital Business Ecosystem
        </title>

        {/* SEO DESCRIPTION */}
        <meta
          name="description"
          content="Discover Nasara, Africa's Digital Business Ecosystem. Buy and sell products, connect with farmers and businesses, explore services, create content and discover opportunities across Ghana."
        />

        {/* WEBSITE IDENTITY */}
        <meta
          name="application-name"
          content="Nasara"
        />

        <meta
          name="author"
          content="Nasara"
        />

        {/* CANONICAL URL */}
        <link
          rel="canonical"
          href="https://nasaraapp.vercel.app/"
        />

        {/* SEARCH ENGINE INDEXING */}
        <meta
          name="robots"
          content="index, follow, max-image-preview:large"
        />

        <meta
          name="googlebot"
          content="index, follow"
        />

        {/* GOOGLE WEBSITE STRUCTURED DATA */}
        <script type="application/ld+json">
          {JSON.stringify(websiteStructuredData)}
        </script>

        {/* APPLE MOBILE SETTINGS */}
        <meta
          name="apple-mobile-web-app-capable"
          content="yes"
        />

        <meta
          name="apple-mobile-web-app-title"
          content="Nasara"
        />

        <meta
          name="mobile-web-app-capable"
          content="yes"
        />

        {/* SOCIAL SHARING METADATA */}
        <meta
          property="og:title"
          content="Nasara – Africa's Digital Business Ecosystem"
        />

        <meta
          property="og:description"
          content="Buy, sell, connect, create and grow with Nasara. Explore Ghana's digital business ecosystem."
        />

        <meta
          property="og:url"
          content="https://nasaraapp.vercel.app/"
        />

        <meta
          property="og:type"
          content="website"
        />

        <meta
          property="og:site_name"
          content="Nasara"
        />

        <meta
          property="og:locale"
          content="en_GH"
        />

        {/* APP ICONS */}
        <link
          rel="apple-touch-icon"
          href="/apple-touch-icon.png"
        />

        <link
          rel="icon"
          type="image/png"
          href="/favicon.png"
        />

        <ScrollViewStyleReset />
      </head>

      <body>{children}</body>
    </html>
  );
}