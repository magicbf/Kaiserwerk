import {
  CalendarDays,
  Download,
  FlaskConical,
  Flag,
  FolderOpen,
  GitBranchPlus,
  Globe,
  HardDrive,
  Landmark,
  Languages,
  Layers,
  Lightbulb,
  Map,
  Network,
  ScrollText,
  Settings,
  ShieldCheck,
  SquareTerminal,
  UserRoundPlus,
  WandSparkles,
  type LucideIcon,
  Music,
  Swords,
  Box,
  Cog,
  Factory,
  Compass,
  Paintbrush,
  Scale,
  CalendarClock,
  Handshake,
  Palette,
  Wand,
  SlidersHorizontal,
  GitCompare,
  Camera,
  AppWindow,
} from "lucide-react";
import type { ModuleId } from "../lib/store";

export interface NavItem {
  id: ModuleId;
  label: string;
  icon: LucideIcon;
  /** shown in the module header */
  title?: string;
  ready?: boolean;
}

export interface NavGroup {
  title: string;
  items: NavItem[];
}

export const NAV: NavGroup[] = [
  {
    title: "Project",
    items: [
      { id: "overview", label: "Overview", icon: FolderOpen, ready: true },
      { id: "game", label: "Game & DLCs", icon: HardDrive, ready: true },
      { id: "snapshots", label: "Snapshots", icon: Camera, ready: true },
      { id: "mod-export", label: "Mod & export", icon: Download, ready: true },
    ],
  },
  {
    title: "Wizards",
    items: [
      { id: "wiz-country", label: "New country", icon: WandSparkles, ready: true },
      { id: "wiz-tech", label: "New technology", icon: Lightbulb, ready: true },
      { id: "wiz-focus", label: "New focus tree", icon: GitBranchPlus, ready: true },
    ],
  },
  {
    title: "Map and world",
    items: [
      { id: "map", label: "Map & provinces", icon: Map, ready: true },
      { id: "states", label: "States", icon: Layers, ready: true },
      { id: "regions", label: "Strategic regions", icon: Globe, ready: true },
      { id: "rules", label: "Game rules", icon: SlidersHorizontal, ready: true },
      { id: "diplomacy", label: "Diplomacy & AI", icon: Handshake, ready: true },
      { id: "startdates", label: "Start dates", icon: CalendarClock, ready: true },
      { id: "painter", label: "Map painter", icon: Paintbrush, ready: true },
    ],
  },
  {
    title: "Countries",
    items: [
      { id: "countries", label: "Countries", icon: Flag, ready: true },
      { id: "extras", label: "Names & flags", icon: Flag, ready: true },
      { id: "characters", label: "Characters & leaders", icon: UserRoundPlus, ready: true },
    ],
  },
  {
    title: "Content",
    items: [
      { id: "focus", label: "Focus trees", icon: Network, ready: true },
      { id: "tech", label: "Technology & research", icon: FlaskConical, ready: true },
      { id: "ideas", label: "Ideas & spirits", icon: Landmark, ready: true },
      { id: "ideologies", label: "Ideologies", icon: Scale, ready: true },
      { id: "scripted", label: "Scripted effects", icon: Wand, ready: true },
      { id: "events", label: "Events", icon: CalendarDays, ready: true },
      { id: "decisions", label: "Decisions", icon: ScrollText, ready: true },
      { id: "units", label: "Units & divisions", icon: Swords, ready: true },
      { id: "equipment", label: "Equipment", icon: Cog, ready: true },
      { id: "doctrines", label: "Doctrines", icon: Compass, ready: true },
      { id: "mio", label: "Industrial organisations", icon: Factory, ready: true },
      { id: "windows", label: "Custom windows", icon: AppWindow, ready: true },
      { id: "gui", label: "Menus & sounds", icon: Palette, ready: true },
      { id: "models", label: "3D models", icon: Box, ready: true },
      { id: "radio", label: "Music & radio", icon: Music, ready: true },
      { id: "loc", label: "Localisation", icon: Languages, ready: true },
    ],
  },
  {
    title: "Tools",
    items: [
      { id: "validator", label: "Validator", icon: ShieldCheck, ready: true },
      { id: "conflicts", label: "Mod conflicts", icon: GitCompare, ready: true },
      { id: "script", label: "Script view", icon: SquareTerminal },
      { id: "settings", label: "Settings & updates", icon: Settings, ready: true },
    ],
  },
];

export const NAV_ITEMS = NAV.flatMap((g) => g.items.map((i) => ({ ...i, group: g.title })));
