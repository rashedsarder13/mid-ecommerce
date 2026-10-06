import { looksLikeHtml } from "@/lib/richtext";

/** Admin-authored rich text (or legacy plain text). HTML input is sanitised server-side by sanitizeRichHtml. */
export function RichContent({ html, className = "" }: { html: string; className?: string }) {
  if (!looksLikeHtml(html)) return <p className={`rich-content whitespace-pre-line ${className}`}>{html}</p>;
  return <div className={`rich-content ${className}`} dangerouslySetInnerHTML={{ __html: html }} />;
}
