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
  'home.title': 'Tu CV, solo con hechos reales',
  'home.lead': 'Importa tu CV maestro, confirma tus hechos, pega una oferta y genera un CV a medida.',
  'home.rule.label': 'Regla de honestidad:',
  'home.rule': 'la aplicación nunca afirma hechos sin confirmar. Solo los hechos que confirmaste llegan al CV o cuentan para la puntuación de encaje.',
  'home.flow': 'Cómo funciona',
  'home.go': 'Ir',
  'home.s1.title': 'Importar tu CV maestro',
  'home.s1.text': 'Pega tu CV en markdown en la bóveda.',
  'home.s1.hint': '{n} hechos importados',
  'home.s1.empty': 'Aún no hay hechos',
  'home.s2.title': 'Confirmar hechos',
  'home.s2.text': 'Revisa lo que es cierto en una entrevista corta.',
  'home.s2.hint': '{n} sin confirmar',
  'home.s2.done': 'Todo confirmado',
  'home.s3.title': 'Pegar una oferta',
  'home.s3.text': 'Analizamos qué requisitos cubres de verdad.',
  'home.s4.title': 'Generar el CV',
  'home.s4.text': 'Descarga la versión a medida en MD, DOCX o PDF.',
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
  'home.title': 'Your resume, built only from real facts',
  'home.lead': 'Import your master CV, confirm your facts, paste a job offer and generate a tailored resume.',
  'home.rule.label': 'Honesty rule:',
  'home.rule': 'the app never claims unconfirmed facts. Only the facts you confirmed reach the resume or count toward the fit score.',
  'home.flow': 'How it works',
  'home.go': 'Go',
  'home.s1.title': 'Import your master CV',
  'home.s1.text': 'Paste your CV as markdown in the vault.',
  'home.s1.hint': '{n} facts imported',
  'home.s1.empty': 'No facts yet',
  'home.s2.title': 'Confirm facts',
  'home.s2.text': 'Review what is true in a short interview.',
  'home.s2.hint': '{n} unverified',
  'home.s2.done': 'All confirmed',
  'home.s3.title': 'Paste a job offer',
  'home.s3.text': 'We analyze which requirements you truly cover.',
  'home.s4.title': 'Generate the resume',
  'home.s4.text': 'Download the tailored version as MD, DOCX or PDF.',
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
