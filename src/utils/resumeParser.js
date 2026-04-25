import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";

if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjsLib.version}/legacy/build/pdf.worker.min.mjs`;
}

function readAsArrayBuffer(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Failed to read resume PDF."));
    reader.readAsArrayBuffer(file);
  });
}

async function extractPdfText(file) {
  const pdfData = await readAsArrayBuffer(file);
  const loadingTask = pdfjsLib.getDocument({
    data: pdfData,
  });

  const pdf = await loadingTask.promise;
  const pages = [];

  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber);
    const textContent = await page.getTextContent();
    const text = textContent.items.map((item) => item.str).join(" ").trim();
    if (text) {
      pages.push(text);
    }
  }

  return pages.join(" ").trim();
}

export async function extractResumeText(file) {
  const isPdf =
    file?.type === "application/pdf" || String(file?.name || "").toLowerCase().endsWith(".pdf");

  if (!isPdf) {
    throw new Error("Only PDF resumes are supported.");
  }

  const text = await extractPdfText(file);
  if (!text) {
    throw new Error("Could not extract readable text from this PDF.");
  }

  return text;
}
