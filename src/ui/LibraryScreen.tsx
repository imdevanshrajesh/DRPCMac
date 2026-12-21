import { useEffect, useState } from "react";
import type { AnilistHit } from "../anime/anilist";
import { searchAnime } from "../anime/anilist";
import { isMacOS } from "../lib/platform";
import {
  equipAnime,
  equippedAnime,
  removeAnime,
  setScreen,
  upsertAnime,
  useAppState,
} from "../store";
import type { AnimePreset } from "../types";

const emptyForm = (): AnimePreset => ({
  id: crypto.randomUUID(),
  name: "",
  coverUrl: "",
  gifUrl: "",
  wikiUrl: "",
  trailerUrl: "",
  note: "",
});

export function LibraryScreen() {
  const state = useAppState();
  const equipped = equippedAnime();
  const isMac = isMacOS();
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<AnilistHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState<AnimePreset | null>(null);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setHits([]);
      setSearching(false);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const handle = window.setTimeout(() => {
      searchAnime(q)
        .then((results) => {
          if (!cancelled) {
            setHits(results);
            setError("");
          }
        })
        .catch(() => {
          if (!cancelled) setError("Could not search AniList.");
        })
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [query]);

  function saveForm(equip: boolean) {
    if (!form?.name.trim()) return;
    upsertAnime({ ...form, name: form.name.trim() }, equip);
    setForm(null);
  }

  function fromHit(hit: AnilistHit) {
    setForm({
      id: `anilist-${hit.id}`,
      name: hit.name,
      coverUrl: hit.coverUrl,
      gifUrl: "",
      wikiUrl: hit.wikiUrl,
      trailerUrl: hit.trailerUrl,
      note: "",
      anilistId: hit.id,
    });
  }

  return (
    <div className="flex min-h-full flex-col px-5 pb-6">
      <header
        data-tauri-drag-region
        className={`mb-4 flex items-center justify-between pt-2.5 pr-1 ${isMac ? "pl-16" : ""}`}
      >
        <button type="button" className="font-bold" onClick={() => setScreen("timer")}>
          ← Timer
        </button>
        <h1 data-tauri-drag-region className="text-lg font-extrabold">
          Anime library
        </h1>
        <button type="button" className="font-bold" onClick={() => setForm(emptyForm())}>
          New
        </button>
      </header>

      <input
        className="ghost-field"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search AniList…"
      />
      {searching ? <p className="mt-2 text-sm text-white/70">Searching…</p> : null}
      {error ? <p className="mt-2 text-sm text-white/80">{error}</p> : null}

      {hits.length > 0 ? (
        <div className="mt-3 space-y-2">
          {hits.map((hit) => (
            <button
              key={hit.id}
              type="button"
              className="panel flex w-full items-center gap-3 p-2 text-left"
              onClick={() => fromHit(hit)}
            >
              {hit.coverUrl ? (
                <img src={hit.coverUrl} alt="" className="h-12 w-12 rounded-md object-cover" />
              ) : (
                <div className="h-12 w-12 rounded-md bg-black/20" />
              )}
              <span className="min-w-0 flex-1 truncate font-bold">{hit.name}</span>
            </button>
          ))}
        </div>
      ) : null}

      <h2 className="mt-5 mb-2 text-sm font-extrabold uppercase tracking-wider text-white/70">
        Saved
      </h2>
      <div className="space-y-2">
        {state.anime.length === 0 ? (
          <p className="text-sm text-white/70">
            Search AniList or add a custom preset. Equip one to show its cover, wiki, and trailer
            on Discord.
          </p>
        ) : (
          state.anime.map((item) => {
            const active = equipped?.id === item.id;
            return (
              <div key={item.id} className="panel flex items-center gap-3 p-2">
                {item.gifUrl || item.coverUrl ? (
                  <img
                    src={item.gifUrl || item.coverUrl}
                    alt=""
                    className="gif-thumb h-12 w-12 rounded-md"
                  />
                ) : (
                  <div className="h-12 w-12 rounded-md bg-black/20" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold">{item.name}</p>
                  <p className="truncate text-xs text-white/70">{item.note || "No note"}</p>
                </div>
                <button
                  type="button"
                  className="text-xs font-extrabold"
                  onClick={() => equipAnime(active ? null : item.id)}
                >
                  {active ? "Unequip" : "Equip"}
                </button>
                <button type="button" className="text-xs font-bold" onClick={() => setForm(item)}>
                  Edit
                </button>
                <button
                  type="button"
                  className="text-xs font-bold"
                  onClick={() => removeAnime(item.id)}
                >
                  Delete
                </button>
              </div>
            );
          })
        )}
      </div>

      {form ? (
        <div
          data-no-drag
          className="fixed inset-0 z-30 flex items-end bg-black/40 p-4 sm:items-center"
        >
          <form
            className="panel w-full space-y-2 bg-[#2b2b2b] p-4"
            onSubmit={(event) => {
              event.preventDefault();
              saveForm(true);
            }}
          >
            <h3 className="font-extrabold">Preset</h3>
            <Field
              label="Name"
              value={form.name}
              onChange={(name) => setForm({ ...form, name })}
            />
            <Field
              label="Cover URL"
              value={form.coverUrl}
              onChange={(coverUrl) => setForm({ ...form, coverUrl })}
            />
            <Field
              label="GIF URL (optional, used on Discord)"
              value={form.gifUrl}
              onChange={(gifUrl) => setForm({ ...form, gifUrl })}
            />
            <Field
              label="Wiki URL"
              value={form.wikiUrl}
              onChange={(wikiUrl) => setForm({ ...form, wikiUrl })}
            />
            <Field
              label="Trailer URL"
              value={form.trailerUrl}
              onChange={(trailerUrl) => setForm({ ...form, trailerUrl })}
            />
            <Field
              label="Episode / note"
              value={form.note}
              onChange={(note) => setForm({ ...form, note })}
            />
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setForm(null)}>
                Cancel
              </button>
              <button type="submit" className="font-extrabold">
                Save & equip
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block text-xs font-bold text-white/70">
      {label}
      <input
        className="ghost-field mt-1"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}
