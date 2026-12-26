export function downloadArtifactFile(
  content: string,
  title: string,
  extension: string,
  mimeType: string
) {
  const filename = `${title.replace(/[^a-z0-9]+/gi, "-").toLowerCase() || "artifact"}.${extension}`;
  const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
