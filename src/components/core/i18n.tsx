import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import detector from "i18next-browser-languagedetector";
import translationEn from '@/../public/locales/en/translation.json';
import translationZhCN from '@/../public/locales/zh-CN/translation.json';
import translationDeDE from '@/../public/locales/de-DE/translation.json';

const resources = {
  "en": {
    translation: translationEn,
  },
  "zh-CN": {
    translation: translationZhCN,
  },
  "de-DE": {
    translation: translationDeDE,
  }
};

// eslint-disable-next-line import-x/no-named-as-default-member
void i18n
  .use(detector)
  .use(initReactI18next)
  .init({
    resources,
    debug: false,
    fallbackLng: "en",
    keySeparator: false,
    nsSeparator: false, 
    interpolation: {
      escapeValue: false
    },

  });

// eslint-disable-next-line unicorn/prefer-export-from
export default i18n;
