import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  DocumentCategory,
  ForensicCheck,
  ForensicCheckStatus,
} from '../lib/forensics/types';
import {
  LanguageCode,
  TranslationKey,
  VALID_LANGUAGE_CODES,
  translateCategoryName,
  translateCheckBadge,
  translateForensicCheck,
  translateKey,
} from './translations';

export const LANGUAGE_STORAGE_KEY = 'docuseal_language_v1';

interface LanguageContextValue {
  lang: LanguageCode;
  setLang: (next: LanguageCode) => void;
  t: (key: TranslationKey) => string;
  tCategory: (cat: DocumentCategory) => string;
  tBadge: (status: ForensicCheckStatus) => string;
  tCheck: (check: ForensicCheck) => {
    title: string;
    explanation: string;
    reviewerAction: string;
  };
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

function loadInitialLanguage(): LanguageCode {
  try {
    const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY) as LanguageCode | null;
    if (saved && VALID_LANGUAGE_CODES.includes(saved)) {
      return saved;
    }
  } catch {
    // Ignore storage error
  }
  return 'en';
}

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<LanguageCode>(() => loadInitialLanguage());

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
    } catch {
      // Ignore storage error
    }
  }, [lang]);

  const setLang = useCallback((next: LanguageCode) => {
    if (VALID_LANGUAGE_CODES.includes(next)) {
      setLangState(next);
    }
  }, []);

  const t = useCallback((key: TranslationKey) => translateKey(lang, key), [lang]);
  const tCategory = useCallback(
    (cat: DocumentCategory) => translateCategoryName(lang, cat),
    [lang]
  );
  const tBadge = useCallback(
    (status: ForensicCheckStatus) => translateCheckBadge(lang, status),
    [lang]
  );
  const tCheck = useCallback(
    (check: ForensicCheck) => translateForensicCheck(lang, check),
    [lang]
  );

  return (
    <LanguageContext.Provider value={{ lang, setLang, t, tCategory, tBadge, tCheck }}>
      {children}
    </LanguageContext.Provider>
  );
};

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    return {
      lang: 'en',
      setLang: () => undefined,
      t: (key) => translateKey('en', key),
      tCategory: (cat) => translateCategoryName('en', cat),
      tBadge: (status) => translateCheckBadge('en', status),
      tCheck: (check) => translateForensicCheck('en', check),
    };
  }
  return ctx;
}
