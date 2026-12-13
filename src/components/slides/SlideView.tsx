import type { SlideContent } from "@/lib/schemas/slide";

const STORAGE_BASE = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/slide-images`;

export function imageUrl(path: string) {
  return `${STORAGE_BASE}/${path}`;
}

/** 뷰어·미리보기·편집기에서 공용으로 쓰는 슬라이드 렌더러 (모바일 세로 기준) */
export function SlideView({ content }: { content: SlideContent }) {
  switch (content.type) {
    case "title":
      return (
        <div className="flex h-full flex-col items-center justify-center gap-3 px-8 text-center">
          <h1 className="text-4xl font-bold leading-tight text-balance">{content.title}</h1>
          {content.subtitle && <p className="text-lg text-zinc-400">{content.subtitle}</p>}
        </div>
      );
    case "text":
      return (
        <div className="flex h-full flex-col justify-center gap-4 px-8">
          {content.heading && <h2 className="text-2xl font-semibold">{content.heading}</h2>}
          <p className="whitespace-pre-line text-lg leading-relaxed text-zinc-200">{content.body}</p>
        </div>
      );
    case "image":
      return (
        <div className="flex h-full flex-col items-center justify-center gap-3 px-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={imageUrl(content.path)} alt={content.caption ?? ""} className="max-h-[75%] w-full rounded-xl object-contain" />
          {content.caption && <p className="text-center text-sm text-zinc-400">{content.caption}</p>}
        </div>
      );
    case "stat":
      return (
        <div className="flex h-full flex-col items-center justify-center gap-2 px-8 text-center">
          <p className="text-base text-zinc-400">{content.label}</p>
          <p className="text-7xl font-bold tabular-nums">{content.value}</p>
          {content.description && <p className="text-base text-zinc-300">{content.description}</p>}
        </div>
      );
  }
}
