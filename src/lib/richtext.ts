/** True when a description holds HTML from the rich editor (older descriptions are plain text). */
export const looksLikeHtml = (value: string) => /<\/?[a-z][\s\S]*>/i.test(value);
