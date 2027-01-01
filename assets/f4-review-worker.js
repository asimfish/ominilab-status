"use strict";
self.onmessage = async function (event) {
  try {
    const {name, pack} = event.data;
    if (!["iodine_clock", "solgel"].includes(name)) throw new Error("未知实验");
    const runtime = new URL("vendor/pyodide-0.27.7/", self.location.href).href;
    importScripts(runtime + "pyodide.js");
    const python = await loadPyodide({ indexURL: runtime });
    python.unpackArchive(pack, "zip", {extractDir: "/f4"});
    python.globals.set("experiment", name);
    const raw = await python.runPythonAsync([
      "import sys",
      "from pathlib import Path",
      "sys.path.insert(0, '/f4')",
      "from replay import replay",
      "output = Path('/report.json')",
      "replay(experiment, output)",
      "output.read_text()"
    ].join("\n"));
    self.postMessage({raw});
  } catch (error) {
    self.postMessage({error: String(error.message || error)});
  }
};
