import { NAV_ITEMS } from "../components/nav";
import type { ModuleId } from "../lib/store";

const PLANS: Partial<Record<ModuleId, string[]>> = {
  overview: ["Create a new mod or open an existing one", "Recent mods, validation status and last export"],
  "mod-export": ["Mod name, version, thumbnail and supported game version", "One-click export to Documents\\Paradox Interactive\\Hearts of Iron IV\\mod"],
  "wiz-country": ["Pick states on the map, name, colour and flag", "Ideology, leader and starting techs", "Writes tag, country, history, flags and localisation"],
  "wiz-tech": ["Pick a tree, era year and a free slot", "Name, cost and bonuses from a plain-language list"],
  "wiz-focus": ["Start from a blank tree or copy a vanilla one", "Assign it to a country"],
  characters: ["Leaders, generals, admirals and advisors", "Portraits from your install"],
  focus: ["Every focus at its real grid position", "Drag focuses, draw prerequisite and exclusive links", "Rewards from a block list, with the script alongside"],
  tech: ["Trees laid out like the in-game research screen", "Edit year, cost, prerequisites and bonuses", "Research speed and slots, starting techs per country"],
  ideas: ["National spirits, laws and advisors from templates"],
  events: ["Event chains with options built from blocks"],
  decisions: ["Decision categories and missions"],
  loc: ["One table for every key, English first, other languages as stubs"],
  validator: ["Map rules: unique colours, each province in one state and region", "Script rules from the game's own documentation", "Reads error.log after a test launch"],
  script: ["The exact script each editor writes, side by side"],
};

export function Placeholder({ id }: { id: ModuleId }) {
  const item = NAV_ITEMS.find((i) => i.id === id);
  return (
    <div className="page">
      <div className="eyebrow">{item?.group}</div>
      <h2>{item?.label}</h2>
      <p className="lead">This module is planned and not built yet.</p>
      <div className="card soon-card">
        <h3>What it will do</h3>
        <ul>
          {(PLANS[id] ?? ["Coming in a later build"]).map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
