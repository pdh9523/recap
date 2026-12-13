import type { SlideContent } from "@/lib/schemas/slide";
import { ACCENT, INK_MUTED } from "@/lib/theme";

const STORAGE_BASE = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/slide-images`;

export function imageUrl(path: string) {
  return `${STORAGE_BASE}/${path}`;
}

/** 뷰어·미리보기·편집기에서 공용으로 쓰는 슬라이드 렌더러 (모바일 세로 기준). 색은 SlideStage에서 상속. */
export function SlideView({ content }: { content: SlideContent }) {
  switch (content.type) {
    case "title":
      return (
        <div className="flex h-full flex-col justify-center gap-5 px-9">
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
        <div className="flex h-full flex-col justify-center gap-5 px-9">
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
        <div className="flex h-full flex-col items-center justify-center gap-4 px-5">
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
    case "stat":
      return (
        <div className="flex h-full flex-col justify-center gap-3 px-9">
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
