import { createFileRoute } from "@tanstack/react-router";
import { TripApp } from "@/components/trip-app";
import { HOME_DESCRIPTION, HOME_TITLE, publicPageHead, websiteStructuredData } from "@/lib/seo";

export const Route = createFileRoute("/")({
  head: () => publicPageHead("/", HOME_TITLE, HOME_DESCRIPTION),
  component: Home,
});

function Home() {
  const structuredData = websiteStructuredData();
  return <>
    {structuredData && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: structuredData }} />}
    <TripApp />
  </>;
}
