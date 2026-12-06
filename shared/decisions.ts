// Decisions and their categories: the mod's two files are generated completely from this model.
import { inner } from "./focus.ts";
import { parseSpans, type SNode, type SVal } from "./edit.ts";

export interface DecisionCategory {
  id: string;
  /** sprite name of the category icon */
  icon: string;
  priority: number;
  /** only this country sees it (empty = everyone) */
  tag: string;
}

export interface Decision {
  id: string;
  category: string;
  /** sprite name */
  icon: string;
  /** political power */
  cost: number;
  daysRemove: number;
  daysReEnable: number;
  fireOnce: boolean;
  visible: string;
  available: string;
  complete: string;
  remove: string;
  /** how eager the AI is to take it, 0 = never */
  aiBase: number;
}

export const CATEGORIES_FILE = "common/decisions/categories/kaiserwerk_categories.txt";
export const DECISIONS_FILE = "common/decisions/kaiserwerk_decisions.txt";
const HEADER = "# Written by Kaiserwerk. Change these in the app; edits made here by hand are overwritten.\n";

type SBlock = Extract<SVal, { kind: "block" }>;
const scalar = (b: SBlock, key: string) => {
  const n = b.entries.find((e) => e.key?.toLowerCase() === key);
  return n?.value.kind === "scalar" ? n.value.text : undefined;
};
const sub = (b: SBlock, key: string): SNode | undefined => b.entries.find((e) => e.key?.toLowerCase() === key && e.value.kind === "block");
const body = (t: string, ind: string) => t.trim().split(/\r?\n/).map((l) => `${ind}${l}`).join("\n");

export function parseCategories(src: string): DecisionCategory[] {
  const out: DecisionCategory[] = [];
  for (const n of parseSpans(src).entries) {
    if (!n.key || n.value.kind !== "block") continue;
    const al = sub(n.value, "allowed");
    out.push({ id: n.key, icon: scalar(n.value, "icon") ?? "", priority: Number(scalar(n.value, "priority") ?? 50) || 50, tag: al && al.value.kind === "block" ? scalar(al.value, "original_tag") ?? "" : "" });
  }
  return out;
}

export function writeCategories(cats: DecisionCategory[]): string {
  return HEADER + cats.map((c) => [`${c.id} = {`, ...(c.icon ? [`\ticon = ${c.icon}`] : []), `\tpriority = ${c.priority}`, "\tvisible_when_empty = no", ...(c.tag ? ["\tallowed = {", `\t\toriginal_tag = ${c.tag}`, "\t}"] : []), "}"].join("\n")).join("\n\n") + "\n";
}

export function parseDecisions(src: string): Decision[] {
  const out: Decision[] = [];
  for (const cat of parseSpans(src).entries) {
    if (!cat.key || cat.value.kind !== "block") continue;
    for (const n of cat.value.entries) {
      if (!n.key || n.value.kind !== "block") continue;
      const b = n.value;
      const ai = sub(b, "ai_will_do");
      out.push({
        id: n.key,
        category: cat.key,
        icon: scalar(b, "icon") ?? "",
        cost: Number(scalar(b, "cost") ?? 0) || 0,
        daysRemove: Number(scalar(b, "days_remove") ?? 0) || 0,
        daysReEnable: Number(scalar(b, "days_re_enable") ?? 0) || 0,
        fireOnce: scalar(b, "fire_only_once") === "yes",
        visible: inner(src, sub(b, "visible")),
        available: inner(src, sub(b, "available")),
        complete: inner(src, sub(b, "complete_effect")),
        remove: inner(src, sub(b, "remove_effect")),
        aiBase: ai && ai.value.kind === "block" ? Number(scalar(ai.value, "base") ?? 0) || 0 : 0,
      });
    }
  }
  return out;
}

export function writeDecisions(list: Decision[]): string {
  const cats = [...new Set(list.map((d) => d.category))];
  const parts = cats.map((c) => {
    const items = list.filter((d) => d.category === c).map((d) => {
      const L = [`\t${d.id} = {`];
      if (d.icon) L.push(`\t\ticon = ${d.icon}`);
      L.push(`\t\tcost = ${d.cost}`);
      if (d.daysRemove > 0) L.push(`\t\tdays_remove = ${d.daysRemove}`);
      if (d.daysReEnable > 0) L.push(`\t\tdays_re_enable = ${d.daysReEnable}`);
      if (d.fireOnce) L.push("\t\tfire_only_once = yes");
      if (d.visible.trim()) L.push("\t\tvisible = {", body(d.visible, "\t\t\t"), "\t\t}");
      if (d.available.trim()) L.push("\t\tavailable = {", body(d.available, "\t\t\t"), "\t\t}");
      if (d.complete.trim()) L.push("\t\tcomplete_effect = {", body(d.complete, "\t\t\t"), "\t\t}");
      if (d.remove.trim()) L.push("\t\tremove_effect = {", body(d.remove, "\t\t\t"), "\t\t}");
      L.push("\t\tai_will_do = {", `\t\t\tbase = ${d.aiBase}`, "\t\t}", "\t}");
      return L.join("\n");
    });
    return `${c} = {\n${items.join("\n\n")}\n}`;
  });
  return HEADER + parts.join("\n\n") + "\n";
}

export const upsertBy = <T extends { id: string }>(list: T[], x: T): T[] => (list.some((i) => i.id === x.id) ? list.map((i) => (i.id === x.id ? x : i)) : [...list, x]);
