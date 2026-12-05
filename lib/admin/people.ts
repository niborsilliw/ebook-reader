// Pure helpers for Robin's page: reading a pasted list, the invitation
// message in the reader's language, and what a reader has cost.

export type Person = { name: string | null; email: string };

const EMAIL = /[^\s<>,;"'()]+@[^\s<>,;"'()]+\.[^\s<>,;"'()]+/;

/**
 * One person per line, however it was pasted: "Ada Lovelace <ada@x.org>",
 * "Ada Lovelace, ada@x.org", "ada@x.org Ada" or a bare address. Lines with no
 * address are skipped; the same address twice counts once.
 */
export function parsePeople(text: string): Person[] {
  const seen = new Set<string>();
  const people: Person[] = [];
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(EMAIL);
    if (!match) continue;
    const email = match[0].toLowerCase();
    if (seen.has(email)) continue;
    seen.add(email);
    const name = line.replace(match[0], " ").replace(/[<>,;"'()\t]/g, " ").replace(/\s+/g, " ").trim();
    people.push({ name: name || null, email });
  }
  return people;
}

export const firstName = (name: string | null) => name?.split(" ")[0] || null;

/** The note Robin sends himself, by WhatsApp or email, signed by him. */
export function inviteMessage(lang: string | null, name: string | null, email: string) {
  const first = firstName(name);
  switch (lang) {
    case "es":
      return `${first ? `Hola, ${first}:` : "Hola:"} me gustaría que probaras Nancy, la aplicación de lectura que estoy haciendo. Abre nancyreader.com en el móvil, escribe ${email} y Nancy te enviará un enlace para entrar. Si la añades a la pantalla de inicio, se abre como una app. Es gratis mientras la probamos.\n\nRobin`;
    case "ca":
      return `${first ? `Hola, ${first}:` : "Hola:"} m’agradaria que provessis la Nancy, l’aplicació de lectura que estic fent. Obre nancyreader.com al mòbil, escriu-hi ${email} i la Nancy t’enviarà un enllaç per entrar. Si l’afegeixes a la pantalla d’inici, s’obre com una app. És gratuïta mentre la provem.\n\nRobin`;
    default:
      return `${first ? `Hello ${first},` : "Hello,"} I'd like you to try Nancy, the reading app I'm making. Open nancyreader.com on your phone, put in ${email}, and Nancy will email you a link to sign in. Add it to your home screen and it opens like an app. It's free while we test it.\n\nRobin`;
  }
}

export const whatsappLink = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;
export const mailLink = (email: string, text: string) =>
  `mailto:${email}?subject=${encodeURIComponent("Nancy")}&body=${encodeURIComponent(text)}`;

// Mistral Medium 3.5 list prices (USD per token) and Exa's per-search price.
// Check them when the model or plan changes.
const PRICE = { input: 1.5 / 1e6, output: 7.5 / 1e6, search: 7 / 1000 };

export function aiCost(r: { input_tokens: number; output_tokens: number; web_searches: number }) {
  return Number(r.input_tokens) * PRICE.input + Number(r.output_tokens) * PRICE.output + Number(r.web_searches) * PRICE.search;
}

export function duration(seconds: number) {
  const m = Math.round(Number(seconds) / 60);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${m % 60 ? `${m % 60} min` : ""}`.trim();
}
