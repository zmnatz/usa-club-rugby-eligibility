import { describe, expect, test } from "bun:test";
import { classifyLink } from "./analyticsEvents";
import { clubCalendarPath, matchReportUrl, reportProblemUrl, sideFeedHref, ISSUES_URL, SUPPORT_URL } from "./paths";

const ORIGIN = "https://eligibility.example";

describe("classifyLink", () => {
  test("subscribe links by method", () => {
    expect(classifyLink("/club/abc/feed/", ORIGIN)).toEqual({ name: "subscribe", params: { method: "rss" } });
    expect(classifyLink(sideFeedHref("abc", "feed", "mens-d1"), ORIGIN)?.params).toEqual({ method: "rss" });
    expect(classifyLink(clubCalendarPath("abc") + "/", ORIGIN)?.params).toEqual({ method: "calendar_file" });
    expect(classifyLink("webcal://eligibility.example/club/abc/calendar/", ORIGIN)?.params).toEqual({ method: "add_to_calendar" });
  });

  test("report-an-issue links by kind", () => {
    expect(classifyLink(ISSUES_URL, ORIGIN)).toEqual({ name: "report_issue", params: { kind: "general" } });
    expect(classifyLink(reportProblemUrl({ kind: "rules-engine", season: "2024/2025" }), ORIGIN)?.params).toEqual({ kind: "rules-engine" });
    expect(classifyLink(reportProblemUrl({ kind: "archive-correction", season: "2024/2025" }), ORIGIN)?.params).toEqual({ kind: "archive-correction" });
    const side = { name: "n", score: 1, starters: 15, substitutes: 8 };
    const match = { season: "s", competition: { id: "1", name: "c" }, fixtureId: "2", dateTime: "d", pageUrl: "p", xplorerUrl: "x", home: side, away: side, events: null } as unknown as Parameters<typeof matchReportUrl>[0];
    expect(classifyLink(matchReportUrl(match), ORIGIN)?.params).toEqual({ kind: "match-record" });
  });

  test("the support link", () => {
    expect(classifyLink(SUPPORT_URL, ORIGIN)).toEqual({ name: "open_support", params: {} });
  });

  test("USA Club Rugby's official pages", () => {
    expect(classifyLink("https://usaclub.rugby/eligibility/", ORIGIN)?.name).toBe("open_usa_club_rugby");
  });

  test("Rugby Xplorer links", () => {
    expect(classifyLink("https://xplorer.rugby/match-centre/1", ORIGIN)?.name).toBe("open_rugby_xplorer");
    expect(classifyLink("https://www.xplorer.rugby/x", ORIGIN)?.name).toBe("open_rugby_xplorer");
  });

  test("ignores everything else", () => {
    expect(classifyLink("/club/abc/", ORIGIN)).toBeNull();
    expect(classifyLink("https://evilxplorer.rugby/", ORIGIN)).toBeNull();
    expect(classifyLink("https://github.com/other/repo/issues", ORIGIN)).toBeNull();
    expect(classifyLink("mailto:a@b.c", ORIGIN)).toBeNull();
    expect(classifyLink("#top", ORIGIN)).toBeNull();
  });
});
