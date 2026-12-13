import type { SlideContent } from "@/lib/schemas/slide";
import { ACCENT, INK_MUTED } from "@/lib/theme";
import { fmtCount, formatDuration } from "@/lib/format";

const STORAGE_BASE = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/slide-images`;

export function imageUrl(path: string) {
  return `${STORAGE_BASE}/${path}`;
}

/** 뷰어·미리보기·편집기에서 공용으로 쓰는 슬라이드 렌더러 (모바일 세로 기준). 색은 SlideStage에서 상속. */
export function SlideView({ content }: { content: SlideContent }) {
  switch (content.type) {
    case "title":
      return (
        <div className="flex min-h-0 flex-1 flex-col justify-center gap-5 px-9">
          <span className="h-1 w-12 rounded-full" style={{ backgroundColor: ACCENT }} />
          <h1 className="text-[2.75rem] font-black leading-[1.15] tracking-tight text-balance break-keep">{content.title}</h1>
          {content.subtitle && (
            <p className="text-lg leading-relaxed break-keep" style={{ color: INK_MUTED }}>
              {content.subtitle}
            </p>
          )}
        </div>
      );
    case "text":
      return (
        <div className="flex min-h-0 flex-1 flex-col justify-center gap-5 px-9">
          {content.heading && (
            <h2 className="text-3xl font-extrabold leading-snug tracking-tight break-keep" style={{ color: ACCENT }}>
              {content.heading}
            </h2>
          )}
          <p className="whitespace-pre-line text-xl leading-[1.75] break-keep">{content.body}</p>
        </div>
      );
    case "image":
      return (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 px-5">
          {content.path && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={imageUrl(content.path)} alt={content.caption ?? ""} className="max-h-[75%] w-full rounded-2xl object-contain shadow-2xl shadow-black/40" />
          )}
          {content.caption && (
            <p className="text-center text-base break-keep" style={{ color: INK_MUTED }}>
              {content.caption}
            </p>
          )}
        </div>
      );
    case "ranking": {
      const time = content.format === "time";
      const fmt = (n: number) => (time ? formatDuration(n) : fmtCount(n));
      const unit = time ? "" : content.unit;
      const max = Math.max(...content.items.map((i) => i.value), 1);
      return (
        <div className="flex min-h-0 flex-1 flex-col justify-center gap-6 px-8">
          <div className="flex flex-col gap-2">
            <p className="text-lg font-medium break-keep" style={{ color: INK_MUTED }}>
              {content.label}
            </p>
            {content.total !== undefined && (
              <p className="flex items-baseline gap-1.5 leading-none">
                <span className="text-[3.75rem] font-black tracking-tight tabular-nums" style={{ color: ACCENT }}>
                  {fmt(content.total)}
                </span>
                {unit && <span className="text-2xl font-bold">{unit}</span>}
              </p>
            )}
          </div>
          <ol className="flex flex-col gap-4">
            {content.items.map((item, i) => (
              <li key={i} className="flex flex-col gap-1.5">
                <div className="flex items-baseline gap-3">
                  <span className={`w-7 shrink-0 font-black tabular-nums ${i === 0 ? "text-3xl" : "text-xl"}`} style={{ color: i === 0 ? ACCENT : INK_MUTED }}>
                    {i + 1}
                  </span>
                  <span className={`min-w-0 flex-1 truncate break-keep ${i === 0 ? "text-xl font-extrabold" : "text-lg font-semibold"}`}>{item.name}</span>
                  <span className="shrink-0 tabular-nums text-base" style={{ color: i === 0 ? ACCENT : INK_MUTED }}>
                    {fmt(item.value)}
                    {unit}
                  </span>
                </div>
                {content.showBars && (
                  <div className="ml-10 h-1.5 overflow-hidden rounded-full bg-black/25">
                    <div className="h-full rounded-full" style={{ width: `${(item.value / max) * 100}%`, backgroundColor: i === 0 ? ACCENT : "rgba(245,239,230,0.55)" }} />
                  </div>
                )}
              </li>
            ))}
          </ol>
        </div>
      );
    }
    case "stat":
      return (
        <div className="flex min-h-0 flex-1 flex-col justify-center gap-3 px-9">
          <p className="text-lg font-medium break-keep" style={{ color: INK_MUTED }}>
            {content.label}
          </p>
          <p className="text-[5.5rem] font-black leading-none tracking-tight tabular-nums" style={{ color: ACCENT }}>
            {content.value}
          </p>
          {content.description && <p className="text-xl leading-relaxed break-keep">{content.description}</p>}
        </div>
      );
  }
}
