import { INK, slideColor } from "@/lib/theme";

/** 슬라이드 배경·글자색을 입히는 무대. 뷰어/미리보기/편집기가 함께 쓴다. */
export function SlideStage({ index, className = "", children }: { index: number; className?: string; children: React.ReactNode }) {
  const bg = slideColor(index);
  return (
    <div
      className={`flex flex-col transition-colors duration-500 ${className}`}
      style={{ backgroundColor: bg, backgroundImage: "linear-gradient(180deg, rgba(255,255,255,0.06), rgba(0,0,0,0.18))", color: INK }}
    >
      {children}
    </div>
  );
}
