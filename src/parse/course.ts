import { type $, assertFound, clean, content, htmlToText, isoDate, load, param } from "./common.js";

export interface Appointment {
  weekday: string;
  date: string;
  start?: string;
  end?: string;
  flag?: string;
  room?: { id?: string; name: string };
}

export interface CourseDetail {
  number: string;
  types: string[];
  title: string;
  registration?: string;
  modes: string[];
  instructors: { id?: string; name: string }[];
  /** Label/value pairs of the key-value table (labels are in the requested language). */
  details: Record<string, string>;
  curricula: { label: string; points: { id?: string; name: string }[] }[];
  semesterHours?: string;
  language?: string;
  appointments: Appointment[];
  icalUrl?: string;
  /** Text sections such as contents, learning outcomes, assessment (headings in the requested language). */
  sections: { heading: string; text: string }[];
  lastEdited?: string;
}

function parseAppointments($: $): { rows: Appointment[]; ical?: string } {
  const rows: Appointment[] = [];
  let ical: string | undefined;
  content($)
    .find("table.tab tr")
    .each((_, tr) => {
      const tds = $(tr).children("td");
      const href = tds.find('a[href*="ical"]').first().attr("href");
      if (href && !href.startsWith("webcal") && !ical) ical = href;
      if (tds.length < 5) return;
      const date = isoDate(tds.eq(1).text());
      if (!date) return;
      const time = /(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})/.exec(tds.eq(2).text());
      const flagEl = tds.eq(3).find("span").first();
      const roomA = tds.eq(4).find('a[href*="C=R"]').first();
      const a: Appointment = { weekday: clean(tds.eq(0).text()).replace(/,$/, ""), date };
      if (time) {
        a.start = time[1];
        a.end = time[2];
      }
      const flag = clean(flagEl.attr("title") ?? tds.eq(3).text());
      if (flag) a.flag = flag;
      if (roomA.length) {
        const id = param(roomA.attr("href"), "N");
        a.room = { name: clean(roomA.text()), ...(id ? { id } : {}) };
      } else if (clean(tds.eq(4).text())) {
        a.room = { name: clean(tds.eq(4).text()) };
      }
      rows.push(a);
    });
  return { rows, ical };
}

export function parseCourse(html: string): CourseDetail {
  const $ = load(html);
  assertFound($, "Course");
  const tables = content($).find("table.tab");

  // Header table: number, types, title (+ registration info)
  const head = tables.first().find("tr").eq(1).children("td");
  if (head.length < 4) throw new Error("course page has unexpected structure");
  const titleCell = head.eq(3);
  const title = clean(titleCell.find("b span").first().text() || titleCell.find("b").first().text());
  const modes = titleCell
    .find("img[alt]")
    .map((_, i) => clean($(i).attr("alt")))
    .get()
    .filter(Boolean);
  const regCell = titleCell.clone();
  regCell.find("b").first().remove();
  const registration = htmlToText($, regCell).replace(/\n+/g, " ").trim();

  const detail: CourseDetail = {
    number: clean(head.eq(0).text()),
    types: [head.eq(1).text(), head.eq(2).text()].map(clean).filter(Boolean),
    title,
    modes,
    instructors: [],
    details: {},
    curricula: [],
    appointments: [],
    sections: [],
  };
  if (registration) detail.registration = registration;

  // Key-value table(s): th-style label cell followed by value cell
  content($)
    .find("table.tab tr")
    .each((_, tr) => {
      const tds = $(tr).children("td");
      if (tds.length !== 2 || !tds.eq(0).hasClass("thd")) return;
      const label = clean(tds.eq(0).text());
      const value = tds.eq(1);
      detail.details[label] = htmlToText($, value).replace(/\n+/g, "; ");
      if (/LV-Leiter|Instructor/i.test(label)) {
        value.find('a[href*="C=P"]').each((_, a) => {
          const id = param($(a).attr("href"), "N");
          detail.instructors.push({ name: clean($(a).text()), ...(id ? { id } : {}) });
        });
      } else if (/Planpunkte|Subject/i.test(label)) {
        const points: { id?: string; name: string }[] = [];
        value.find('a[href*="C=U"]').each((_, a) => {
          const id = param($(a).attr("href"), "P");
          points.push({ name: clean($(a).text()), ...(id ? { id } : {}) });
        });
        detail.curricula.push({ label, points });
      } else if (/Semesterstunden|Credit hours/i.test(label)) {
        detail.semesterHours = clean(value.text());
      } else if (/Unterrichtssprache|Language of instruction/i.test(label)) {
        detail.language = clean(value.text());
      }
    });

  const appt = parseAppointments($);
  detail.appointments = appt.rows;
  if (appt.ical) detail.icalUrl = appt.ical;

  // Text sections: heading cell (colspan=3, thdb) followed by a body row
  content($)
    .find("td.thdb[colspan=3]")
    .each((_, th) => {
      const body = $(th).parent().next("tr").children("td").first();
      const heading = clean($(th).text()).replace(/:$/, "");
      const text = htmlToText($, body);
      if (heading && text) detail.sections.push({ heading, text });
    });

  const edited = /(?:Zuletzt bearbeitet|Last (?:edited|modified|updated))\s*:?\s*(\d{2}\.\d{2}\.\d{4}\s+\d{2}:\d{2})/i.exec(
    clean(content($).text()),
  )?.[1];
  if (edited) detail.lastEdited = edited;
  return detail;
}
