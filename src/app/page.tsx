import { Viewer } from "@/components/Viewer";
import { getActiveSession, getSlides } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function Home() {
  const session = await getActiveSession();
  const slides = session ? await getSlides(session.recap_id) : [];
  return <Viewer key={session?.id ?? "none"} initialSession={session} slides={slides} />;
}
