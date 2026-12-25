// The calendar feeds for everything and for each pathway (HANDOFF §10): approved programs, and the dates of the facts the
// pages show, each saying when its page was read. A pathway with
// no dated deadline still gets its (empty) calendar, so a subscription made today keeps working.
import type { APIRoute, GetStaticPaths } from "astro";
import { buildCalendar, calendarResponse } from "../../../lib/ics";
import { factEvents, feedFacts } from "../../../lib/list-calendar";
import { loadLive } from "../../../lib/live-data";

export const getStaticPaths = (async () => {
  const { programs, facts, pathways, today } = await loadLive();
  const approved = new Set(programs.map((p) => p.program.slug));
  const events = (topic?: Parameters<typeof feedFacts>[2]) => factEvents(feedFacts(facts, approved, topic), today);
  return [
    { params: { feed: "all" }, props: { name: "All", programs, events: events() } },
    ...pathways.map((p) => ({
      params: { feed: p.slug },
      props: { name: p.title, programs: programs.filter((x) => x.program.pillar === p.pillar), events: events(p.pillar) },
    })),
  ];
}) satisfies GetStaticPaths;

export const GET: APIRoute = ({ props }) =>
  calendarResponse(buildCalendar(props.name as string, props.programs as Parameters<typeof buildCalendar>[1], new Date(), props.events as ReturnType<typeof factEvents>));
