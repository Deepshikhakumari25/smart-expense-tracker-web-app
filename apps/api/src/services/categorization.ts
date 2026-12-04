const rules: Array<[string[], string]> = [
  [["uber", "ola"], "Transport"],
  [["zomato", "swiggy", "cafe", "restaurant"], "Food"],
  [["amazon", "flipkart"], "Shopping"],
  [["rent"], "Housing"]
];

export function categorizeDescription(description: string) {
  const normalized = description.toLowerCase();
  for (const [keywords, category] of rules) {
    if (keywords.some((keyword) => normalized.includes(keyword))) return category;
  }
  return null;
}
