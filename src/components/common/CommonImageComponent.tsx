"use client";

import { useRef, useState } from "react";
import { ImagePlus, Trash2 } from "lucide-react";
import CommonImageShow from "@/components/common/CommonImageShow";

const FILE_SIZE = 1024 * 1024 * 5; // 5MB

const MIME_MAP: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
};

const cn = (...parts: (string | undefined | false | null)[]) => parts.filter(Boolean).join(" ");

type Props = {
  label?: string;
  /** Called with the picked file (uploaded by the parent when the form is saved), or null when cleared. */
  setImageFile: (file: File | null) => void;
  className?: string;
  required?: boolean;
  error?: string | null;
  /** Already-stored media path, shown through CommonImageShow. */
  fileName?: string | null;
  allowTypes?: string[];
  onRemove?: () => void;
  /** Extra check on the picked file (e.g. dimensions); resolve with an error message to reject it. */
  validateFile?: (file: File) => Promise<string | null>;
  /** Helper text shown under the picker. */
  hint?: string;
};

/** File picker with local preview — same flow as the reference project's CommonImageComponent. */
export default function CommonImageComponent({
  label,
  setImageFile,
  className,
  required = false,
  error,
  fileName,
  allowTypes = ["png", "jpeg", "jpg", "webp"],
  onRemove,
  validateFile,
  hint,
}: Props) {
  const [image, setImage] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const reset = () => {
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setLocalError(null);

    if (file.size > FILE_SIZE) {
      reset();
      return setLocalError("File size should be less than 5MB");
    }
    const ext = file.name.split(".").pop()?.toLowerCase();
    const allowedMimes = allowTypes.map((t) => MIME_MAP[t.toLowerCase()]);
    if (!ext || !allowTypes.map((t) => t.toLowerCase()).includes(ext) || !allowedMimes.includes(file.type)) {
      reset();
      return setLocalError(`Invalid file type. Allowed: ${allowTypes.join(", ")}`);
    }

    if (validateFile) {
      const problem = await validateFile(file);
      if (problem) {
        reset();
        return setLocalError(problem);
      }
    }

    setImageFile(file);
    const reader = new FileReader();
    reader.onload = () => setImage(reader.result as string);
    reader.readAsDataURL(file);
  };

  const handleRemoveImage = () => {
    setImage(null);
    setImageFile(null);
    setLocalError(null);
    onRemove?.();
    reset();
  };

  const frame = cn("group relative size-full rounded-lg border-2 border-dashed", (error || localError) && "border-red-500");
  const removeButton = (
    <button
      type="button"
      aria-label="Remove image"
      className="absolute -right-3 -top-3 z-10 scale-90 rounded-full bg-red-50 p-1.5 text-red-600 opacity-0 shadow-md transition-all duration-300 hover:bg-red-100 focus:opacity-100 focus:outline-none focus:ring-2 focus:ring-red-500 group-hover:scale-100 group-hover:opacity-100"
      onClick={handleRemoveImage}
    >
      <Trash2 size={14} />
    </button>
  );

  return (
    <div>
      {label && (
        <label className="mb-2 flex gap-1 text-sm font-medium">
          {label}
          {required && <span className="text-red-500">*</span>}
        </label>
      )}
      <div className={cn("flex size-32 flex-col gap-4", className)}>
        {image ? (
          <div className={frame}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={image} alt="Selected" className="size-full rounded-lg object-contain p-0.5" />
            {removeButton}
          </div>
        ) : fileName ? (
          <div className={frame}>
            <CommonImageShow fileName={fileName} className="size-full rounded-lg p-0.5" />
            {removeButton}
          </div>
        ) : (
          <div
            className={cn(
              "flex size-full cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed bg-cream hover:border-brand",
              (error || localError) && "border-red-500"
            )}
            onClick={() => fileInputRef.current?.click()}
          >
            <ImagePlus size={24} />
            <div className="text-center text-xs text-black/50">Upload image</div>
          </div>
        )}
        <input
          ref={fileInputRef}
          type="file"
          className="hidden"
          accept={allowTypes.map((ext) => "." + ext).join(",")}
          onChange={handleFileChange}
        />
      </div>
      {hint && !(error || localError) && <p className="mt-2 max-w-md text-xs leading-relaxed text-black/50">{hint}</p>}
      {(error || localError) && (
        <p className="mt-1 text-sm text-red-600" role="alert">
          {error || localError}
        </p>
      )}
    </div>
  );
}
