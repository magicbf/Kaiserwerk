// Plain-language steps for sharing a mod by hand. Written next to the exported files and shown in the app.
export interface GuideInfo { name: string; folder: string; zip: string; modPath: string }

export interface Section { title: string; steps: string[] }

export function guideSections(g: GuideInfo): Section[] {
  return [
    {
      title: "A. Give the mod to a friend (the zip)",
      steps: [
        `Send them the file ${g.zip}. Any way works: chat, email, a download link.`,
        "They close HOI4 and its launcher.",
        "They open the folder  Documents > Paradox Interactive > Hearts of Iron IV > mod  (create it if it is missing).",
        `They unpack the zip right there, so that this folder has both "${g.folder}" and "${g.folder}.mod" in it. Do not put them in a new sub-folder.`,
        "They start the Paradox launcher, open Playsets, and add the mod from the list of mods. They tick it on.",
        "They start the game. If the mod is not in the list, the two items from step 4 are not directly inside the mod folder.",
      ],
    },
    {
      title: "B. Put it on the Steam Workshop with the launcher (easiest)",
      steps: [
        "In Kaiserwerk, open Mod & export, fix anything the Steam Workshop checklist still marks, and press Ctrl+S to save.",
        "Make the thumbnail with the buttons on that page (this adds thumbnail.png to your mod).",
        "Press Copy page text in Kaiserwerk. You will paste it in step 6.",
        "Open the Paradox launcher and go to the Mods section. Your mod is listed because it sits in your mod folder.",
        "Look for an option to upload or publish the mod to Steam Workshop on your mod's entry. The launcher's wording changes between versions, so look for words like Upload, Publish or Share.",
        "Fill in the title and description, paste the page text, choose who can see it (start with private), and confirm.",
        "Open Steam, go to your profile, Workshop items, and check the page. Switch it to public when you are happy.",
      ],
    },
    {
      title: "C. Upload with steamcmd (more steps, not tested by Kaiserwerk yet)",
      steps: [
        "Download steamcmd from Valve (search for \"steamcmd download\", use the official Valve page) and unpack it into a folder, for example C:\steamcmd.",
        "In Kaiserwerk press Prepare Workshop upload. It writes workshop.vdf, upload.cmd and description.txt into the workshop folder.",
        "Copy upload.cmd to the same folder as steamcmd.exe if steamcmd is not on your PATH.",
        "Open the Command Prompt, go to that folder and run:  upload.cmd YOUR_STEAM_LOGIN_NAME",
        "steamcmd asks for your password and your Steam Guard code. Type them there. Kaiserwerk never sees them.",
        "When it says the item was uploaded, note the number it prints (the Workshop id). Paste that number into Kaiserwerk's Workshop id box so the next upload updates the same page.",
        "Check the page in Steam under Workshop items. It starts as private, so only you can see it.",
      ],
    },
  ];
}

export function guideText(g: GuideInfo): string {
  const out = [
    `How to share "${g.name}"`,
    "=".repeat(30),
    "",
    `Your mod lives in: ${g.modPath}`,
    "Nothing here changes your game files. These are only copies.",
    "",
  ];
  for (const s of guideSections(g)) {
    out.push(s.title, "-".repeat(s.title.length));
    s.steps.forEach((t, i) => out.push(`${i + 1}. ${t}`));
    out.push("");
  }
  return out.join("\r\n");
}
