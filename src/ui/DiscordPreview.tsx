import type { PresencePreview } from "../types";

export function DiscordPreview({ preview }: { preview: PresencePreview }) {
  return (
    <section className="panel no-drag p-3 text-left">
      <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.16em] text-white/60">
        Discord
      </p>
      <div className="flex gap-3 rounded-xl bg-[#111214] p-3">
        <div className="relative shrink-0">
          {preview.largeImage ? (
            <img
              src={preview.largeImage}
              alt=""
              className="gif-thumb h-16 w-16 rounded-lg"
            />
          ) : (
            <div className="flex h-16 w-16 items-center justify-center rounded-lg bg-[#5865f2] text-lg font-extrabold">
              {preview.appName.slice(0, 1)}
            </div>
          )}
          {preview.smallImage ? (
            <img
              src={preview.smallImage}
              alt=""
              className="gif-thumb absolute -right-1 -bottom-1 h-7 w-7 rounded-full ring-2 ring-[#111214]"
            />
          ) : null}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold text-white/45">{preview.headerKind}</p>
          <p className="truncate text-sm font-bold text-white">{preview.appName}</p>
          <p className="truncate text-sm text-white/80">{preview.details}</p>
          <p className="truncate text-sm text-white/60">{preview.state}</p>
          {preview.timeLabel ? (
            <p className="text-xs font-semibold text-[#23a559]">{preview.timeLabel}</p>
          ) : null}
        </div>
      </div>
      {preview.buttons.length > 0 ? (
        <div className="mt-2 grid grid-cols-2 gap-2">
          {preview.buttons.map((button) => (
            <div
              key={button.label}
              className="rounded-md bg-[#111214] px-2 py-2 text-center text-xs font-bold text-white/80"
            >
              {button.label}
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}
