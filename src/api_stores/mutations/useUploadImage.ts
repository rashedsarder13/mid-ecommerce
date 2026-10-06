import { useMutation } from "@tanstack/react-query";
import { uploadImageAction } from "@/lib/actions/media";

type UploadInput = File | { file: File; previousPath?: string };

/** Uploads one image to the backend and resolves with its stored (folder-relative) path. */
export const useUploadImage = (folder: string) =>
  useMutation<string, Error, UploadInput>({
    mutationFn: async (input) => {
      const { file, previousPath } = input instanceof File ? { file: input, previousPath: undefined } : input;
      const formData = new FormData();
      formData.append("file", file);
      formData.append("folder", folder);
      if (previousPath) formData.append("previousPath", previousPath);
      const result = await uploadImageAction(formData);
      if (!result.ok) throw new Error(result.error);
      return result.url;
    },
  });
