// Registro de idiomas de la app
import { french } from './fr.js';
import { italian } from './it.js';
import { german } from './de.js';
import { chinese } from './zh.js';

export const LANGUAGES = [french, italian, german, chinese];

export function getLanguage(code) {
  return LANGUAGES.find((language) => language.code === code) ?? null;
}

export const languageRegistry = { get: getLanguage, codes: () => LANGUAGES.map((l) => l.code) };
