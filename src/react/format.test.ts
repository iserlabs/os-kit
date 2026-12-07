import { describe, expect, it } from "vitest";
import { dayParts, formatClock, formatDay, formatStamp, formatTime, linkHref, monthOf } from "./format";

describe("dates and times that cannot exist are refused, not printed", () => {
  it("dayParts reads a real day and rejects an impossible one", () => {
    expect(dayParts("2026-09-27")).toMatchObject({ y: 2026, m: 9, d: 27, wd: 0 });
    for (const bad of ["2026-13-45", "2026-02-30", "2026-00-10", "2026-04-31", "26-09-27"]) expect(dayParts(bad), bad).toBeNull();
  });
  it("an impossible day is shown as it was given, never as 'undefined'", () => {
    expect(formatDay("2026-13-45")).toBe("2026-13-45");
    expect(monthOf("2026-13-45")).toBe("No date on record");
    expect(formatDay("2026-09-27")).toBe("Sun, Sep 27");
  });
  it("formatTime rejects an hour or minute that does not exist", () => {
    expect(formatTime("25:61")).toBe("25:61");
    expect(formatTime("16:30")).toBe("4:30 PM");
    expect(formatTime("17:00")).toBe("5 PM");
    expect(formatTime("00:05")).toBe("12:05 AM");
  });
});

describe("one clock: times print in the platform's time zone", () => {
  const at = "2026-12-06T19:10:00.000Z";
  it("the same instant reads differently east and west, and never in the viewer's own zone", () => {
    expect(formatClock(at, "America/New_York")).toBe("2:10 PM");
    expect(formatClock(at, "America/Los_Angeles")).toBe("11:10 AM");
    expect(formatStamp(at, "Asia/Tokyo")).toBe("Dec 7, 4:10 AM");
  });
});

describe("a link field is only ever a web, mail or relative address", () => {
  it("allows https, http, mailto and relative", () => {
    for (const ok of [
      "https://90northbroadway.com",
      "http://example.com/a?b=1",
      "mailto:a@b.co",
      "/happenings",
      "./x",
      "../x",
      "?record=a",
      "#top",
    ])
      expect(linkHref(ok), ok).toBe(ok);
  });
  it("refuses script and data addresses, however they are dressed", () => {
    for (const bad of [
      "javascript:alert(1)",
      "JavaScript:alert(1)",
      " javascript:alert(1)",
      "java\nscript:alert(1)",
      "java\tscript:alert(1)",
      "data:text/html,<b>x</b>",
      "vbscript:x",
    ])
      expect(linkHref(bad), JSON.stringify(bad)).toBeNull();
  });
});
