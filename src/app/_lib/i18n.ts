export type Lang = 'es' | 'en';

/** Spanish is the source of truth for the key set; `en` is typed against it. */
export const es = {
  'brand': 'Career Vault',
  'nav.home': 'Inicio',
  'nav.vault': 'Bóveda',
  'nav.interview': 'Entrevista',
  'nav.newOffer': 'Nueva oferta',
  'nav.versions': 'Versiones',
  'nav.label': 'Navegación principal',
  'lang.label': 'Idioma',
  'common.loading': 'Cargando…',
  'err.EMPTY_OFFER': 'Pega el texto de la oferta antes de analizarla.',
  'err.NO_REQUIREMENTS': 'No se encontraron requisitos en el texto. Revisa que sea una oferta completa.',
  'err.LLM_NOT_CONFIGURED': 'No hay ningún proveedor de IA configurado. Define la clave del proveedor en el archivo .env y reinicia el servidor.',
  'err.LLM_UPSTREAM_ERROR': 'El proveedor de IA no respondió bien. Inténtalo de nuevo en unos minutos.',
  'err.OFFER_NOT_FOUND': 'No encontramos esa oferta.',
  'err.VERSION_NOT_FOUND': 'No encontramos esa versión.',
  'err.NO_PROFILE': 'Primero importa tu CV maestro en la bóveda.',
  'err.BAD_REQUEST': 'La solicitud no es válida. Revisa los datos e inténtalo otra vez.',
  'err.FACT_NOT_FOUND': 'No encontramos ese hecho. Puede que ya no exista.',
  'err.QUESTION_NOT_FOUND': 'Esa pregunta ya no está disponible.',
  'err.TAILOR_JOB_NOT_FOUND': 'No encontramos ese trabajo de generación. Vuelve a generarlo.',
  'err.UNKNOWN': 'Algo salió mal. Inténtalo de nuevo.',
};

export type Key = keyof typeof es;

export const en: Record<Key, string> = {
  'brand': 'Career Vault',
  'nav.home': 'Home',
  'nav.vault': 'Vault',
  'nav.interview': 'Interview',
  'nav.newOffer': 'New offer',
  'nav.versions': 'Versions',
  'nav.label': 'Main navigation',
  'lang.label': 'Language',
  'common.loading': 'Loading…',
  'err.EMPTY_OFFER': 'Paste the job offer text before analyzing it.',
  'err.NO_REQUIREMENTS': 'No requirements were found in the text. Make sure it is a complete job offer.',
  'err.LLM_NOT_CONFIGURED': 'No AI provider is configured. Set the provider key in the .env file and restart the server.',
  'err.LLM_UPSTREAM_ERROR': 'The AI provider did not respond properly. Try again in a few minutes.',
  'err.OFFER_NOT_FOUND': 'We could not find that offer.',
  'err.VERSION_NOT_FOUND': 'We could not find that version.',
  'err.NO_PROFILE': 'First import your master CV in the vault.',
  'err.BAD_REQUEST': 'The request is not valid. Check the data and try again.',
  'err.FACT_NOT_FOUND': 'We could not find that fact. It may no longer exist.',
  'err.QUESTION_NOT_FOUND': 'That question is no longer available.',
  'err.TAILOR_JOB_NOT_FOUND': 'We could not find that generation job. Generate it again.',
  'err.UNKNOWN': 'Something went wrong. Try again.',
};

export const dictionaries: Record<Lang, Record<Key, string>> = { es, en };

/** Looks up a key and fills `{name}` placeholders. */
export function translate(lang: Lang, key: Key, vars?: Record<string, string | number>): string {
  const s = dictionaries[lang][key];
  return vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : s;
}

/** Friendly message for an API error code; unknown codes fall back to a generic message. */
export function errorText(lang: Lang, code: unknown): string {
  const key = `err.${String(code)}`;
  return translate(lang, (key in es ? key : 'err.UNKNOWN') as Key);
}
