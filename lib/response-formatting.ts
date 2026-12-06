export function stripInternalCitationMarkers(text: string) {
  return text
    .replace(/filecite[^]*/gu, "")
    .replace(/【\d+(?::\d+)?†[^】]+】/gu, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
