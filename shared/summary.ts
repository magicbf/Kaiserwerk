// What a mod contains, counted from its files, for the overview page.
import { parseCharacters } from "./characters.ts";
import { parseCategories, parseDecisions } from "./decisions.ts";
import { parseEvents } from "./events.ts";
import { parseFocusFile } from "./focus.ts";
import { parseIdeas } from "./ideas.ts";
import type { Station } from "./radio.ts";
import { parseTechFile } from "./tech.ts";

export interface Summary {
  countries: number;
  focusTrees: number;
  focuses: number;
  techs: number;
  characters: number;
  spirits: number;
  events: number;
  decisions: number;
  stations: number;
  songs: number;
  states: number;
  files: number;
}

export function summarise(files: Map<string, string>): Summary {
  const s: Summary = { countries: 0, focusTrees: 0, focuses: 0, techs: 0, characters: 0, spirits: 0, events: 0, decisions: 0, stations: 0, songs: 0, states: 0, files: files.size };
  for (const [rel, t] of files) {
    try {
      if (/^common\/country_tags\//.test(rel)) s.countries += (t.match(/^\s*[A-Z0-9]{3}\s*=\s*"/gm) ?? []).length;
      else if (/^history\/states\//.test(rel)) s.states++;
      else if (/^common\/national_focus\/.+\.txt$/.test(rel)) {
        const f = parseFocusFile(t);
        s.focusTrees += f.trees.length;
        s.focuses += f.trees.reduce((n, x) => n + x.focuses.length, 0) + f.shared.length;
      } else if (/^common\/technologies\/.+\.txt$/.test(rel)) s.techs += parseTechFile(t).techs.length;
      else if (/^common\/characters\//.test(rel)) s.characters += parseCharacters(t).length;
      else if (/^common\/ideas\//.test(rel)) s.spirits += parseIdeas(t).length;
      else if (/^events\/.+\.txt$/.test(rel)) s.events += parseEvents(t).length;
      else if (/^common\/decisions\/categories\//.test(rel)) parseCategories(t);
      else if (/^common\/decisions\/.+\.txt$/.test(rel)) s.decisions += parseDecisions(t).length;
      else if (/\.kwradio\.json$/.test(rel)) {
        const st = JSON.parse(t) as Station;
        s.stations++;
        s.songs += st.songs.length;
      }
    } catch {
      /* a file this app cannot read is the validator's job to report */
    }
  }
  return s;
}
