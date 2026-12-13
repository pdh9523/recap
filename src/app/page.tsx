import { Viewer } from "@/components/Viewer";
import { getActiveSession, getRecapTitle, getSlides } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function Home() {
  const session = await getActiveSession();
  const [slides, title] = session ? await Promise.all([getSlides(session.recap_id), getRecapTitle(session.recap_id)]) : [[], ""];
  return <Viewer key={session?.id ?? "none"} initialSession={session} slides={slides} title={title} />;
}
