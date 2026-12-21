// One calendar feed per published program (HANDOFF §10).
import type { APIRoute, GetStaticPaths } from "astro";
import { buildCalendar, calendarResponse } from "../../../../lib/ics";
import { loadLive } from "../../../../lib/live-data";
import type { PublishedProgram } from "../../../../lib/program-directory";

export const getStaticPaths = (async () => {
  const { programs } = await loadLive();
  return programs.map((entry) => ({ params: { slug: entry.program.slug }, props: { entry } }));
}) satisfies GetStaticPaths;

export const GET: APIRoute = ({ props }) => {
  const entry = props.entry as PublishedProgram;
  return calendarResponse(buildCalendar(entry.program.name, [entry]));
};
