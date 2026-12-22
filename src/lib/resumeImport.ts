import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import mammoth from 'mammoth';
import JSZip from 'jszip';
import { recognize } from 'tesseract.js';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

async function extractPdf(file: File): Promise<string> {
  const document = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
  const pages: string[] = [];

  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
    const page = await document.getPage(pageNumber);
    const content = await page.getTextContent();
    pages.push(content.items.map((item) => ('str' in item ? item.str : '')).join(' '));
  }

  return pages.join('\n\n');
}

async function extractDocx(file: File): Promise<string> {
  const result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
  return result.value;
}

async function extractPptx(file: File): Promise<string> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const slideNames = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((left, right) => {
      const leftNumber = Number(left.match(/slide(\d+)\.xml$/i)?.[1] ?? 0);
      const rightNumber = Number(right.match(/slide(\d+)\.xml$/i)?.[1] ?? 0);
      return leftNumber - rightNumber;
    });

  const slides: string[] = [];
  for (const slideName of slideNames) {
    const xml = await zip.file(slideName)?.async('text');
    if (!xml) continue;
    const slideDocument = new DOMParser().parseFromString(xml, 'application/xml');
    const text = Array.from(slideDocument.getElementsByTagNameNS('*', 't'))
      .map((node) => node.textContent ?? '')
      .join(' ');
    slides.push(decodeXmlEntities(text));
  }

  return slides.join('\n\n');
}

async function extractImage(file: File): Promise<string> {
  const result = await recognize(file, 'eng');
  return result.data.text;
}

export async function extractResumeText(file: File): Promise<string> {
  const extension = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();

  if (extension === '.txt') {
    return file.text();
  }
  if (extension === '.pdf') {
    return extractPdf(file);
  }
  if (extension === '.docx') {
    return extractDocx(file);
  }
  if (extension === '.pptx') {
    return extractPptx(file);
  }
  if (extension === '.png' || extension === '.jpg' || extension === '.jpeg') {
    return extractImage(file);
  }

  throw new Error(`Unsupported resume file type: ${extension}`);
}
