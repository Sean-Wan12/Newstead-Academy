// One place for names, contact details and outside links.
export const SITE = {
  name: "Lumio",
  centre: "Newstead Academy",
  description:
    "Lumio is Newstead Academy's classroom and family app: check-in, room ratios and each child's day, for Richmond Hill and Markham.",
  email: "info@newsteadacademy.ca",
  website: "https://www.newsteadacademy.ca",
  privacy: "https://www.newsteadacademy.ca/privacy",
  contact: "https://www.newsteadacademy.ca/contact",
} as const;

export const CENTRES = [
  { name: "Richmond Hill", email: "info@newsteadacademy.ca", phone: "(289) 234-8886", tel: "+12892348886" },
  { name: "Markham", email: "markham@newsteadacademy.ca", phone: "(289) 469-0523", tel: "+12894690523" },
] as const;
