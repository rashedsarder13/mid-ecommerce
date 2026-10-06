"use client";

import { useEffect, useRef } from "react";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import TextAlign from "@tiptap/extension-text-align";
import { TextStyle } from "@tiptap/extension-text-style";
import { Color } from "@tiptap/extension-color";
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Heading2,
  Heading3,
  ImagePlus,
  Italic,
  Link as LinkIcon,
  List,
  ListOrdered,
  Minus,
  Quote,
  Redo2,
  Strikethrough,
  Table as TableIcon,
  Underline as UnderlineIcon,
  Undo2,
} from "lucide-react";
import { useUploadImage } from "@/api_stores/mutations/useUploadImage";
import { looksLikeHtml } from "@/lib/richtext";
import { mediaUrl } from "@/lib/media";
import { alertDialog, promptDialog } from "@/lib/store/dialog";

const escapeHtml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function ToolbarButton({
  label,
  active,
  disabled,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()} // keep the editor selection
      onClick={onClick}
      className={`p-1.5 rounded-lg transition-colors disabled:opacity-40 ${
        active ? "bg-brand text-white" : "text-black/70 hover:bg-sand"
      }`}
    >
      {children}
    </button>
  );
}

function Divider() {
  return <span className="w-px h-5 bg-sand mx-1" aria-hidden="true" />;
}

export function RichTextEditor({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
}) {
  const upload = useUploadImage("products");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const loaded = useRef(false);

  const editor = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: true, // keep toolbar active states in sync
    extensions: [
      StarterKit.configure({
        link: { openOnClick: false, HTMLAttributes: { rel: "noopener noreferrer", target: "_blank" } },
      }),
      Image,
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      TextStyle,
      Color,
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
    ],
    content: "",
    editorProps: {
      attributes: { class: "rich-content min-h-[220px] max-h-[520px] overflow-y-auto px-4 py-3 focus:outline-none" },
    },
    onUpdate: ({ editor }) => onChange(editor.getHTML()),
  });

  // Load the saved description once; plain-text legacy values become paragraphs.
  useEffect(() => {
    if (!editor || loaded.current) return;
    loaded.current = true;
    const source = value && !looksLikeHtml(value) ? `<p>${escapeHtml(value).replace(/\n/g, "<br>")}</p>` : value;
    if (!source) return;
    editor.commands.setContent(source, { emitUpdate: false });
  }, [editor, value]);

  if (!editor) return <div className="h-64 rounded-xl border border-sand skeleton" />;

  async function handleImageFile(file: File | undefined) {
    if (!file || !editor) return;
    try {
      const path = await upload.mutateAsync(file);
      // Uploaded files live in the backend's public directory, so the permanent URL goes in the content.
      editor
        .chain()
        .focus()
        .setImage({ src: mediaUrl(path), alt: file.name.replace(/.[^.]+$/, "") })
        .run();
    } catch (err) {
      await alertDialog({
        title: "Couldn't upload the image",
        message: err instanceof Error ? err.message : "Image upload failed.",
        tone: "danger",
      });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function setLink(ed: Editor) {
    const previous = ed.getAttributes("link").href as string | undefined;
    const url = await promptDialog({
      title: previous ? "Edit link" : "Add link",
      message: "Leave it empty to remove the link from the selected text.",
      inputLabel: "Link URL",
      defaultValue: previous ?? "https://",
      placeholder: "https://example.com",
      confirmLabel: "Save Link",
    });
    if (url === null) return;
    if (url.trim() === "") ed.chain().focus().extendMarkRange("link").unsetLink().run();
    else ed.chain().focus().extendMarkRange("link").setLink({ href: url.trim() }).run();
  }

  const chain = () => editor.chain().focus();

  return (
    <div className="rounded-xl border border-sand focus-within:ring-2 focus-within:ring-brand bg-white">
      <div className="flex flex-wrap items-center gap-0.5 border-b border-sand px-2 py-1.5">
        <ToolbarButton label="Bold" active={editor.isActive("bold")} onClick={() => chain().toggleBold().run()}>
          <Bold size={16} />
        </ToolbarButton>
        <ToolbarButton label="Italic" active={editor.isActive("italic")} onClick={() => chain().toggleItalic().run()}>
          <Italic size={16} />
        </ToolbarButton>
        <ToolbarButton
          label="Underline"
          active={editor.isActive("underline")}
          onClick={() => chain().toggleUnderline().run()}
        >
          <UnderlineIcon size={16} />
        </ToolbarButton>
        <ToolbarButton
          label="Strikethrough"
          active={editor.isActive("strike")}
          onClick={() => chain().toggleStrike().run()}
        >
          <Strikethrough size={16} />
        </ToolbarButton>
        <label className="p-1 cursor-pointer" title="Text colour">
          <span className="sr-only">Text colour</span>
          <input
            type="color"
            className="h-6 w-6 cursor-pointer rounded border border-sand bg-transparent p-0"
            value={(editor.getAttributes("textStyle").color as string | undefined) ?? "#000000"}
            onInput={(e) => chain().setColor((e.target as HTMLInputElement).value).run()}
            onChange={() => {}}
          />
        </label>
        <Divider />
        <ToolbarButton
          label="Heading 2"
          active={editor.isActive("heading", { level: 2 })}
          onClick={() => chain().toggleHeading({ level: 2 }).run()}
        >
          <Heading2 size={16} />
        </ToolbarButton>
        <ToolbarButton
          label="Heading 3"
          active={editor.isActive("heading", { level: 3 })}
          onClick={() => chain().toggleHeading({ level: 3 }).run()}
        >
          <Heading3 size={16} />
        </ToolbarButton>
        <ToolbarButton
          label="Bullet list"
          active={editor.isActive("bulletList")}
          onClick={() => chain().toggleBulletList().run()}
        >
          <List size={16} />
        </ToolbarButton>
        <ToolbarButton
          label="Numbered list"
          active={editor.isActive("orderedList")}
          onClick={() => chain().toggleOrderedList().run()}
        >
          <ListOrdered size={16} />
        </ToolbarButton>
        <ToolbarButton
          label="Quote"
          active={editor.isActive("blockquote")}
          onClick={() => chain().toggleBlockquote().run()}
        >
          <Quote size={16} />
        </ToolbarButton>
        <ToolbarButton label="Divider line" onClick={() => chain().setHorizontalRule().run()}>
          <Minus size={16} />
        </ToolbarButton>
        <Divider />
        <ToolbarButton
          label="Align left"
          active={editor.isActive({ textAlign: "left" })}
          onClick={() => chain().setTextAlign("left").run()}
        >
          <AlignLeft size={16} />
        </ToolbarButton>
        <ToolbarButton
          label="Align center"
          active={editor.isActive({ textAlign: "center" })}
          onClick={() => chain().setTextAlign("center").run()}
        >
          <AlignCenter size={16} />
        </ToolbarButton>
        <ToolbarButton
          label="Align right"
          active={editor.isActive({ textAlign: "right" })}
          onClick={() => chain().setTextAlign("right").run()}
        >
          <AlignRight size={16} />
        </ToolbarButton>
        <Divider />
        <ToolbarButton label="Link" active={editor.isActive("link")} onClick={() => setLink(editor)}>
          <LinkIcon size={16} />
        </ToolbarButton>
        <ToolbarButton
          label="Insert table"
          onClick={() => chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
        >
          <TableIcon size={16} />
        </ToolbarButton>
        <ToolbarButton
          label={upload.isPending ? "Uploading image..." : "Insert image"}
          disabled={upload.isPending}
          onClick={() => fileInputRef.current?.click()}
        >
          <ImagePlus size={16} />
        </ToolbarButton>
        <Divider />
        <ToolbarButton label="Undo" disabled={!editor.can().undo()} onClick={() => chain().undo().run()}>
          <Undo2 size={16} />
        </ToolbarButton>
        <ToolbarButton label="Redo" disabled={!editor.can().redo()} onClick={() => chain().redo().run()}>
          <Redo2 size={16} />
        </ToolbarButton>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={(e) => handleImageFile(e.target.files?.[0])}
        />
      </div>
      <div className="relative">
        {placeholder && editor.isEmpty && (
          <p className="pointer-events-none absolute left-4 top-3 text-sm text-black/35" aria-hidden="true">
            {placeholder}
          </p>
        )}
        <EditorContent editor={editor} />
      </div>
      {upload.isPending && <p className="px-4 pb-2 text-xs text-black/50">Uploading image...</p>}
    </div>
  );
}
