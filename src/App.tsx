import { lazy, Suspense } from "react";
import { Shell } from "./components/Shell";
import { useApp } from "./lib/store";
import { GameModule } from "./modules/GameModule";
import { MapModule } from "./modules/MapModule";
import { MapPainterModule } from "./modules/MapPainterModule";
import { IdeologiesModule } from "./modules/IdeologiesModule";
import { StartDatesModule } from "./modules/StartDatesModule";
import { DiplomacyModule } from "./modules/DiplomacyModule";
import { GuiModule } from "./modules/GuiModule";
import { ScriptedModule } from "./modules/ScriptedModule";
import { RulesModule } from "./modules/RulesModule";
import { ConflictsModule } from "./modules/ConflictsModule";
import { CountryExtrasModule } from "./modules/CountryExtrasModule";
import { SnapshotsModule } from "./modules/SnapshotsModule";
import { WindowsModule } from "./modules/WindowsModule";
import { NewCountryModule } from "./modules/NewCountryModule";
import { LocalisationModule } from "./modules/LocalisationModule";
import { FocusModule } from "./modules/FocusModule";
import { CharactersModule } from "./modules/CharactersModule";
import { IdeasModule } from "./modules/IdeasModule";
import { EventsModule } from "./modules/EventsModule";
const ModelsModule = lazy(() => import("./modules/ModelsModule").then((m) => ({ default: m.ModelsModule })));
import { EquipmentModule } from "./modules/EquipmentModule";
import { DoctrinesModule } from "./modules/DoctrinesModule";
import { MioModule } from "./modules/MioModule";
import { UnitsModule } from "./modules/UnitsModule";
import { DecisionsModule } from "./modules/DecisionsModule";
import { RadioModule } from "./modules/RadioModule";
import { TechModule } from "./modules/TechModule";
import { ValidatorModule } from "./modules/ValidatorModule";
import { ModModule } from "./modules/ModModule";
import { OverviewModule } from "./modules/OverviewModule";
import { Placeholder } from "./modules/Placeholder";
import { SettingsModule } from "./modules/SettingsModule";

function Current() {
  const { module } = useApp();
  switch (module) {
    case "overview":
      return <OverviewModule />;
    case "snapshots":
      return <SnapshotsModule />;
    case "mod-export":
      return <ModModule />;
    case "game":
      return <GameModule />;
    case "map":
      return <MapModule initialMode="political" level="province" />;
    case "states":
      return <MapModule initialMode="states" level="state" />;
    case "regions":
      return <MapModule initialMode="regions" level="province" />;
    case "startdates":
      return <StartDatesModule />;
    case "rules":
      return <RulesModule />;
    case "diplomacy":
      return <DiplomacyModule />;
    case "painter":
      return <MapPainterModule />;
    case "countries":
      return <MapModule initialMode="political" level="country" />;
    case "wiz-country":
      return <NewCountryModule />;
    case "focus":
      return <FocusModule />;
    case "wiz-focus":
      return <FocusModule startNew />;
    case "extras":
      return <CountryExtrasModule />;
    case "characters":
      return <CharactersModule />;
    case "ideas":
      return <IdeasModule />;
    case "ideologies":
      return <IdeologiesModule />;
    case "scripted":
      return <ScriptedModule />;
    case "events":
      return <EventsModule />;
    case "windows":
      return <WindowsModule />;
    case "gui":
      return <GuiModule />;
    case "models":
      return <Suspense fallback={<div className="page muted">Loading…</div>}><ModelsModule /></Suspense>;
    case "units":
      return <UnitsModule />;
    case "equipment":
      return <EquipmentModule />;
    case "doctrines":
      return <DoctrinesModule />;
    case "mio":
      return <MioModule />;
    case "decisions":
      return <DecisionsModule />;
    case "radio":
      return <RadioModule />;
    case "tech":
      return <TechModule />;
    case "wiz-tech":
      return <TechModule startNew />;
    case "conflicts":
      return <ConflictsModule />;
    case "validator":
      return <ValidatorModule />;
    case "loc":
      return <LocalisationModule />;
    case "settings":
      return <SettingsModule />;
    default:
      return <Placeholder id={module} />;
  }
}

export default function App() {
  return (
    <Shell>
      <Current />
    </Shell>
  );
}
