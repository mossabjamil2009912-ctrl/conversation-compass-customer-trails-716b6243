import { createContext, useContext, useState, type ReactNode } from "react";
import { Globe } from "lucide-react";
import {
  DEFAULT_CLOUD_LANGUAGE,
  translateCloud,
  type CloudLanguage,
} from "@/lib/cloud-translations";
const CloudLanguageContext = createContext<{
  language: CloudLanguage;
  setLanguage: (language: CloudLanguage) => void;
} | null>(null);
export function CloudLanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<CloudLanguage>(DEFAULT_CLOUD_LANGUAGE);
  return (
    <CloudLanguageContext.Provider value={{ language, setLanguage }}>
      {children}
    </CloudLanguageContext.Provider>
  );
}
export function useCloudLanguage() {
  const context = useContext(CloudLanguageContext);
  const language = context?.language ?? "ar";
  return {
    language,
    direction: language === "ar" ? ("rtl" as const) : ("ltr" as const),
    tr: (text: string) => translateCloud(text, language),
    setLanguage: context?.setLanguage,
  };
}
export function CloudLanguageSwitch() {
  const { language, setLanguage } = useCloudLanguage();
  return (
    <button
      type="button"
      className="cloud-language-switch"
      aria-label={language === "en" ? "Switch to Arabic" : "Switch to English"}
      onClick={() => setLanguage?.(language === "en" ? "ar" : "en")}
    >
      <Globe className="size-4" />
    </button>
  );
}
