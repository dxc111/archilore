export function extractJsonFromText(text: string): string {
  const match = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  let extracted = match ? match[1].trim() : text.trim();
  if (!match) {
    const start = extracted.indexOf('{');
    const end = extracted.lastIndexOf('}');
    if (start !== -1 && end !== -1 && start < end) {
      extracted = extracted.substring(start, end + 1);
    }
  }
  return extracted;
}
