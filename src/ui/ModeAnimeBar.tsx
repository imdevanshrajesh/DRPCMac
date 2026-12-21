import { useState } from "react";
import {
  addProfile,
  currentMode,
  deleteProfile,
  equippedAnime,
  equipAnime,
  setMode,
  updateMode,
  useAppState,
} from "../store";
import { modeArtUrl } from "../media";
import type { Mode } from "../types";
import { ProfileModal, type ProfileDraft } from "./ProfileModal";

export function ModeAnimeBar() {
  const state = useAppState();
  const mode = currentMode();
  const anime = equippedAnime();
  const [modalMode, setModalMode] = useState<"create" | Mode | null>(null);

  function handleSave(draft: ProfileDraft) {
    if (draft.id) {
      updateMode(draft.id, {
        label: draft.label,
        clientId: draft.clientId,
        activityType: draft.activityType,
        color: draft.color,
        gifUrl: draft.gifUrl,
        defaultTask: draft.defaultTask || undefined,
      });
    } else {
      addProfile(
        {
          label: draft.label,
          clientId: draft.clientId,
          activityType: draft.activityType,
          color: draft.color,
          gifUrl: draft.gifUrl,
          defaultTask: draft.defaultTask || undefined,
        },
        true,
      );
    }
    setModalMode(null);
  }

  return (
    <div className="space-y-2 px-5">
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {state.modes.map((item) => {
          const active = item.id === mode.id;
          const gif = modeArtUrl(item);
          return (
            <button
              key={item.id}
              type="button"
              onContextMenu={(event) => {
                event.preventDefault();
                setModalMode(item);
              }}
              title="Click to switch · Right-click to edit"
              className={`flex shrink-0 items-center gap-2 rounded-full py-1.5 pr-3 pl-1.5 text-sm font-bold ${
                active ? "bg-white text-[color:var(--focus-bg)]" : "bg-white/15 hover:bg-white/25"
              }`}
              onClick={() => setMode(item.id)}
            >
              {gif ? (
                <img src={gif} alt="" className="gif-thumb h-7 w-7 rounded-full" />
              ) : (
                <span
                  className="h-7 w-7 rounded-full border border-white/25"
                  style={{ backgroundColor: item.color }}
                />
              )}
              {item.label}
            </button>
          );
        })}
        <button
          type="button"
          className="flex shrink-0 items-center gap-1 rounded-full bg-white/15 px-3 py-2 text-xs font-extrabold hover:bg-white/25"
          onClick={() => setModalMode("create")}
        >
          + Profile
        </button>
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
                {art ? <img src={art} alt="" className="gif-thumb h-6 w-6 rounded-full" /> : null}
                <span className="max-w-28 truncate">{item.name}</span>
              </button>
            );
          })}
        </div>
      ) : null}

      {modalMode ? (
        <ProfileModal
          initial={modalMode === "create" ? null : modalMode}
          title={modalMode === "create" ? "Create Local Profile" : `Edit ${modalMode.label}`}
          onSave={handleSave}
          onDelete={
            modalMode !== "create"
              ? () => {
                  deleteProfile(modalMode.id);
                  setModalMode(null);
                }
              : undefined
          }
          onClose={() => setModalMode(null)}
        />
      ) : null}
    </div>
  );
}
