import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { crc32, makeZip } from "../shared/zip.ts";
import { readiness, workshopVdf, describeMod, suggestTags } from "../shared/workshop.ts";
import { summarise } from "../shared/summary.ts";

describe("zip", () => {
  it("has the right crc", () => expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926));
  it("is a valid archive", async () => {
    const files = new Map([
      ["a/descriptor.mod", new TextEncoder().encode('name="x"\n'.repeat(200))],
      ["a/data.bin", new Uint8Array([1, 2, 3, 4, 5])],
      ["a/empty.txt", new Uint8Array()],
    ]);
    const z = await makeZip(files);
    const dir = mkdtempSync(join(tmpdir(), "kwzip-"));
    const f = join(dir, "t.zip");
    writeFileSync(f, z);
    const py = `import zipfile,sys,json;z=zipfile.ZipFile(sys.argv[1]);print(json.dumps([sorted(z.namelist()), z.testzip(), z.read('a/descriptor.mod').decode()]))`;
    const [names, bad, text] = JSON.parse(execFileSync("python", ["-c", py, f]).toString());
    expect(names).toEqual(["a/data.bin", "a/descriptor.mod", "a/empty.txt"]);
    expect(bad).toBeNull();
    expect(text).toBe('name="x"\n'.repeat(200));
  });
});

describe("workshop", () => {
  const desc = 'name="M"\nversion="1.0"\nsupported_version="1.20.*"\ntags={\n\t"Events"\n}\npicture="thumbnail.png"\n';
  it("readiness", () => {
    expect(readiness(desc, true, 5).every((c) => c.ok)).toBe(true);
    expect(readiness(desc, false, 5).filter((c) => !c.ok).length).toBe(1);
    expect(readiness('name=""', false, 0).filter((c) => !c.ok).length).toBe(6);
  });
  it("vdf and description", () => {
    const v = workshopVdf({ contentFolder: "C:\\a\\m", preview: "C:\\a\\m\\thumbnail.png", title: 'T "q"', description: "l1\nl2", changeNote: "n", visibility: 2 });
    expect(v).toContain('"appid"\t\t"394360"');
    expect(v).toContain("C:/a/m");
    expect(v).toContain("l1\\nl2");
    const s = summarise(new Map());
    expect(describeMod("M", s)).toContain("[h1]M[/h1]");
    expect(suggestTags(s)).toEqual([]);
  });
});
