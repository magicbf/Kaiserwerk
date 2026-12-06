import { Shell } from "./components/Shell";
import { useApp } from "./lib/store";
import { GameModule } from "./modules/GameModule";
import { MapModule } from "./modules/MapModule";
import { Placeholder } from "./modules/Placeholder";
import { SettingsModule } from "./modules/SettingsModule";

function Current() {
  const { module } = useApp();
  switch (module) {
    case "game":
      return <GameModule />;
    case "map":
      return <MapModule initialMode="political" level="province" />;
    case "states":
      return <MapModule initialMode="states" level="state" />;
    case "regions":
      return <MapModule initialMode="regions" level="province" />;
    case "countries":
      return <MapModule initialMode="political" level="country" />;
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
