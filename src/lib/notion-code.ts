import { bundledLanguages, type BundledLanguage } from "shiki/langs";

const aliases = new Map<string, BundledLanguage>([
  ["arduino", "cpp"],
  ["assembly", "asm"],
  ["basic", "vb"],
  ["flow", "javascript"],
  ["fortran", "fortran-free-form"],
  ["java/c/c++/c#", "cpp"],
  ["llvm ir", "llvm"],
  ["markup", "html"],
  ["mathematica", "wolfram"],
  ["vb.net", "vb"],
  ["visual basic", "vb"],
  ["webassembly", "wasm"],
]);

export function notionCodeLanguage(language = ""): BundledLanguage | "text" {
  const name = language.trim().toLowerCase();
  if (Object.hasOwn(bundledLanguages, name)) return name as BundledLanguage;
  return aliases.get(name) ?? "text";
}
