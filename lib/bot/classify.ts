/**
 * Sorts a free-text WhatsApp message into a ticket category.
 * Keyword rules for now (instant, free). Can be swapped for an AI classifier later
 * without touching the bot: keep the same function signature.
 */
export type Category =
  | "Chapters & groups"
  | "Events & reunions"
  | "Jobs & hiring"
  | "Mentoring"
  | "Startups & founders"
  | "Documents & campus"
  | "Giving & sponsorship"
  | "Profile & contact details"
  | "Feedback"
  | "General";

const RULES: [Category, RegExp][] = [
  ["Chapters & groups", /\b(chapter|group|community|join|add me|city group|whatsapp group)\b/i],
  ["Events & reunions", /\b(event|meet ?up|reunion|homecoming|alumni meet|webinar|talk|session|register|ticket)\b/i],
  ["Jobs & hiring", /\b(job|jobs|hiring|hire|opening|vacanc\w*|referral|refer|intern\w*|placement|resume|cv|role)\b/i],
  ["Mentoring", /\b(mentor\w*|mentee|guidance|advice|career|coach\w*)\b/i],
  ["Startups & founders", /\b(startup|founder|funding|invest\w*|pitch|incubat\w*|co-?founder|business idea)\b/i],
  ["Documents & campus", /\b(transcript|degree|certificate|marksheet|verification|document|campus|visit|hostel|library|convocation)\b/i],
  ["Giving & sponsorship", /\b(donat\w*|give back|sponsor\w*|scholarship|contribut\w*|fund(raising)?)\b/i],
  ["Profile & contact details", /\b(update (my )?(details|number|email|profile)|change (my )?(number|email)|my profile|unsubscribe|stop)\b/i],
  ["Feedback", /\b(feedback|suggest\w*|complain\w*|issue|problem|bug|not working)\b/i],
];

export function classify(text: string): Category {
  for (const [cat, re] of RULES) if (re.test(text)) return cat;
  return "General";
}
