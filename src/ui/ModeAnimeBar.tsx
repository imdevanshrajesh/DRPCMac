import { currentMode, equippedAnime, equipAnime, setMode, useAppState } from "../store";
import { modeArtUrl } from "../media";

export function ModeAnimeBar() {
  const state = useAppState();
  const mode = currentMode();
  const anime = equippedAnime();

  return (
    <div className="no-drag space-y-2 px-5">
      <div className="flex gap-2 overflow-x-auto pb-1">
        {state.modes.map((item) => {
          const active = item.id === mode.id;
          const gif = modeArtUrl(item);
          return (
            <button
              key={item.id}
              type="button"
              className={`flex shrink-0 items-center gap-2 rounded-full py-1.5 pr-3 pl-1.5 text-sm font-bold ${
                active ? "bg-white text-[color:var(--focus-bg)]" : "bg-white/15 hover:bg-white/25"
              }`}
              onClick={() => setMode(item.id)}
            >
              {gif ? (
                <img src={gif} alt="" className="gif-thumb h-7 w-7 rounded-full" />
              ) : (
                <span className="h-7 w-7 rounded-full bg-black/20" />
              )}
              {item.label}
            </button>
          );
        })}
      </div>
      {state.anime.length > 0 ? (
        <div className="flex gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold ${
              !anime ? "bg-white/25" : "bg-white/10"
            }`}
            onClick={() => equipAnime(null)}
          >
            No anime
          </button>
          {state.anime.map((item) => {
            const active = anime?.id === item.id;
            const art = item.gifUrl || item.coverUrl;
            return (
              <button
                key={item.id}
                type="button"
                className={`flex shrink-0 items-center gap-2 rounded-full py-1 pr-3 pl-1 text-xs font-bold ${
                  active ? "bg-white/30" : "bg-white/10 hover:bg-white/20"
                }`}
                onClick={() => equipAnime(item.id)}
              >
                {art ? (
                  <img src={art} alt="" className="gif-thumb h-6 w-6 rounded-full" />
                ) : null}
                <span className="max-w-28 truncate">{item.name}</span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
