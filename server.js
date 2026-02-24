// server.js (CommonJS)
const express = require("express");
const multer = require("multer");
const path = require("path");
const { PDFParse } = require("pdf-parse"); // tu versión actual

const app = express();
const upload = multer({ storage: multer.memoryStorage() });

app.use(express.static(__dirname));

app.get("/health", (req, res) => {
  res.json({ ok: true, message: "Server is running" });
});

// Normaliza una línea para comparar (sin afectar el texto mostrado)
function normalizeForCompare(line) {
  return (line || "")
    .replace(/\r/g, "")
    .replace(/[ \t]+/g, " ")
    .trim();
}

function splitToLinesPreserveOrder(text) {
  // pdf-parse a veces mete muchas líneas raras; limpiamos un poco
  const raw = (text || "").replace(/\r/g, "");
  // mantenemos saltos, pero quitamos trailing spaces
  return raw.split("\n").map((l) => l.replace(/[ \t]+$/g, ""));
}

app.post(
  "/compare",
  upload.fields([{ name: "pdf1" }, { name: "pdf2" }]),
  async (req, res) => {
    let parser1 = null;
    let parser2 = null;

    try {
      const f1 = req.files?.pdf1?.[0];
      const f2 = req.files?.pdf2?.[0];

      if (!f1 || !f2) {
        return res.status(400).json({ error: "Falta cargar alguno de los dos archivos" });
      }

      parser1 = new PDFParse({ data: f1.buffer });
      parser2 = new PDFParse({ data: f2.buffer });

      const [r1, r2] = await Promise.all([parser1.getText(), parser2.getText()]);

      await Promise.all([parser1.destroy(), parser2.destroy()]);
      parser1 = null;
      parser2 = null;

      const lines1 = splitToLinesPreserveOrder(r1?.text || "");
      const lines2 = splitToLinesPreserveOrder(r2?.text || "");

      const maxLen = Math.max(lines1.length, lines2.length);

      // Emparejamos por indice
      const compared = [];
      for (let i = 0; i < maxLen; i++) {
        const left = lines1[i] ?? "";
        const right = lines2[i] ?? "";

        const same = normalizeForCompare(left) === normalizeForCompare(right);

        compared.push({
          index: i + 1,
          left,
          right,
          isDifferent: !same,
        });
      }

      res.json({
        meta: {
          linesPdf1: lines1.length,
          linesPdf2: lines2.length,
          totalRows: compared.length,
        },
        rows: compared,
      });
    } catch (err) {
      try {
        if (parser1) await parser1.destroy();
        if (parser2) await parser2.destroy();
      } catch (_) {}

      return res.status(500).json({ error: `Error en servidor: ${err.message}` });
    }
  }
);

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log("Servidor corriendo en:");
  console.log(`http://localhost:${PORT}`);
});