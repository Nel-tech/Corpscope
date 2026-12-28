import type { Metadata } from "next";

const image = {
  url: "/opengraph-image",
  width: 1200,
  height: 630,
  alt: "Corpscope — See the PPA before you resume.",
};

export function createSiteMetadata(siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://corpscope.ng"): Metadata {
  return {
    metadataBase: new URL(siteUrl),
    title: "Corpscope | See the PPA before you resume.",
    description: "See the PPA before you resume. Read and share honest PPA experiences from NYSC corps members.",
    openGraph: {
      type: "website",
      locale: "en_NG",
      siteName: "Corpscope",
      title: "Corpscope | See the PPA before you resume.",
      description: "Read and share honest PPA experiences from NYSC corps members.",
      images: [image],
    },
    twitter: {
      card: "summary_large_image",
      title: "Corpscope | See the PPA before you resume.",
      description: "Read and share honest PPA experiences from NYSC corps members.",
      images: [image],
    },
  };
}

export function createPpaMetadata(ppa: { name: string; state: string; lga: string | null }): Metadata {
  const title = `${ppa.name} in ${ppa.state}${ppa.lga ? `, ${ppa.lga}` : ""} | Corpscope`;
  const description = `Read reviews and ask questions about ${ppa.name} in ${[ppa.state, ppa.lga].filter(Boolean).join(", ")}. See the PPA before you resume.`;
  const ppaImage = { ...image, alt: `Corpscope — ${ppa.name} in ${ppa.state}${ppa.lga ? `, ${ppa.lga}` : ""}` };
  return {
    title,
    description,
    openGraph: { type: "website", title, description, images: [ppaImage] },
    twitter: { card: "summary_large_image", title, description, images: [ppaImage] },
  };
}
