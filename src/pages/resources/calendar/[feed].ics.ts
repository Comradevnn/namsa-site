// The calendar feeds for everything and for each of the six pathways (HANDOFF §10). A pathway with
// no dated deadline still gets its (empty) calendar, so a subscription made today keeps working.
import type { APIRoute, GetStaticPaths } from "astro";
import { buildCalendar, calendarResponse } from "../../../lib/ics";
import { loadLive } from "../../../lib/live-data";

export const getStaticPaths = (async () => {
  const { programs, pathways } = await loadLive();
  return [
    { params: { feed: "all" }, props: { name: "All", programs } },
    ...pathways.map((p) => ({
      params: { feed: p.slug },
      props: { name: p.title, programs: programs.filter((x) => x.program.pillar === p.pillar) },
    })),
  ];
}) satisfies GetStaticPaths;

export const GET: APIRoute = ({ props }) =>
  calendarResponse(buildCalendar(props.name as string, props.programs as Parameters<typeof buildCalendar>[1]));
