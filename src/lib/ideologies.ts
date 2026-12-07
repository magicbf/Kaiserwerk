// The ideologies of the open game and mod together: the game's groups, with the mod's added sub-ideologies and groups.
import { useEffect, useMemo, useState } from "react";
import { IDEOLOGIES } from "../../shared/countryGen";
import { IDEOLOGY_FILE, VANILLA_IDEOLOGY_FILE, parseIdeologies, type IdeologyGroup } from "../../shared/ideologies";
import { api } from "./api";
import { useProject } from "./project";
import { useApp } from "./store";

let cache: { game: string; groups: Promise<IdeologyGroup[]> } | null = null;
const vanillaGroups = (game: string) => {
  if (!cache || cache.game !== game) cache = { game, groups: api.gameReadFile(game, VANILLA_IDEOLOGY_FILE).then(parseIdeologies).catch(() => []) };
  return cache.groups;
};

export interface IdeologyView {
  groups: IdeologyGroup[];
  /** group ids that belong to the game */
  vanilla: Set<string>;
  /** every group id */
  groupIds: string[];
  /** every sub-ideology id */
  typeIds: string[];
}

export function useIdeologies(): IdeologyView {
  const game = useApp().settings.gamePath;
  const p = useProject();
  const [base, setBase] = useState<IdeologyGroup[]>([]);
  useEffect(() => {
    let live = true;
    if (game) void vanillaGroups(game).then((g) => live && setBase(g));
    return () => { live = false; };
  }, [game]);
  return useMemo(() => {
    const vanilla = new Set((base.length ? base.map((g) => g.id) : [...IDEOLOGIES]) as string[]);
    // the mod's copy of the game's file replaces it; the mod's own file adds groups
    const modVanilla = p.current(VANILLA_IDEOLOGY_FILE);
    const first = modVanilla ? parseIdeologies(modVanilla) : base;
    const own = parseIdeologies(p.current(IDEOLOGY_FILE) ?? "");
    const groups = [...first, ...own.filter((o) => !first.some((f) => f.id === o.id))];
    if (!groups.length) groups.push(...IDEOLOGIES.map((id) => ({ id, color: [128, 128, 128] as [number, number, number], types: [], canHostExile: true, canForceGovernment: true, canPuppet: true, canSendVolunteers: true, warImpact: 0.25 })));
    return { groups, vanilla, groupIds: groups.map((g) => g.id), typeIds: groups.flatMap((g) => g.types) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base, p.revision, p.mod]);
}
