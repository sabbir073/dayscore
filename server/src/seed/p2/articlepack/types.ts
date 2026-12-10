// Long-form self-care articles (Part 8): 400-600 words in English, 600-900 in Bangla, each with sources.
// Paragraphs are separated by a blank line. Health advice is general and stays in the admin review queue until a reviewer approves it.
export type Art = { id: string; area: string; en: string; bn: string; title: [string, string]; sources: { name: string; url: string }[] };
export const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
