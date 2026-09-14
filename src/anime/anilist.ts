export interface AnilistHit {
  id: number;
  name: string;
  englishName: string;
  coverUrl: string;
  wikiUrl: string;
  trailerUrl: string;
}

interface AnilistMedia {
  id: number;
  title?: {
    romaji?: string | null;
    english?: string | null;
  } | null;
  coverImage?: { extraLarge?: string | null } | null;
  siteUrl?: string | null;
  trailer?: { id?: string | null; site?: string | null } | null;
}

const QUERY = `
query ($search: String) {
  Page(perPage: 8) {
    media(search: $search, type: ANIME) {
      id
      title { romaji english }
      coverImage { extraLarge }
      siteUrl
      trailer { id site }
    }
  }
}
`;

export function wikipediaUrl(title: string): string {
  const slug = title.trim().replace(/\s+/g, "_");
  return `https://en.wikipedia.org/wiki/${encodeURIComponent(slug)}`;
}

export function youtubeTrailerUrl(id: string): string {
  return `https://www.youtube.com/watch?v=${id}`;
}

export async function searchAnime(search: string): Promise<AnilistHit[]> {
  const q = search.trim();
  if (q.length < 2) return [];

  const response = await fetch("https://graphql.anilist.co", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query: QUERY, variables: { search: q } }),
  });
  if (!response.ok) {
    throw new Error("AniList search failed");
  }
  const json = (await response.json()) as {
    data?: { Page?: { media?: AnilistMedia[] } };
  };
  const media = json.data?.Page?.media ?? [];
  return media.map(toHit);
}

function toHit(media: AnilistMedia): AnilistHit {
  const english = media.title?.english?.trim() || "";
  const romaji = media.title?.romaji?.trim() || "";
  const name = english || romaji || "Untitled";
  const trailerId = media.trailer?.id;
  const trailerSite = media.trailer?.site?.toLowerCase();
  return {
    id: media.id,
    name,
    englishName: english || romaji,
    coverUrl: media.coverImage?.extraLarge || "",
    wikiUrl: wikipediaUrl(english || romaji || name),
    trailerUrl:
      trailerId && trailerSite === "youtube" ? youtubeTrailerUrl(trailerId) : "",
  };
}
