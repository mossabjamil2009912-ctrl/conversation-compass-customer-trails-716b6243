import { afterEach, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import {
  CloudLanguageProvider,
  CloudLanguageSwitch,
  useCloudLanguage,
} from "@/components/CloudLanguage";
import { cloudEnglish, DEFAULT_CLOUD_LANGUAGE, translateCloud } from "@/lib/cloud-translations";
afterEach(cleanup);
function Screen() {
  const { tr, direction } = useCloudLanguage();
  return (
    <section data-testid="language-screen" dir={direction}>
      <h1>{tr("تسجيل الدخول")}</h1>
      <CloudLanguageSwitch />
    </section>
  );
}
it("defaults Cloud to English and left-to-right", () => {
  expect(DEFAULT_CLOUD_LANGUAGE).toBe("en");
  render(
    <CloudLanguageProvider>
      <Screen />
    </CloudLanguageProvider>,
  );
  expect(screen.getByRole("heading", { name: "Log in" })).toBeInTheDocument();
  expect(screen.getByTestId("language-screen")).toHaveAttribute("dir", "ltr");
});
it("switches to Arabic and back without changing the screen state", () => {
  render(
    <CloudLanguageProvider>
      <Screen />
    </CloudLanguageProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Switch to Arabic" }));
  expect(screen.getByRole("heading", { name: "تسجيل الدخول" })).toBeInTheDocument();
  expect(screen.getByTestId("language-screen")).toHaveAttribute("dir", "rtl");
  fireEvent.click(screen.getByRole("button", { name: "Switch to English" }));
  expect(screen.getByRole("heading", { name: "Log in" })).toBeInTheDocument();
});
it("does not change the language outside Cloud", () => {
  render(<Screen />);
  expect(screen.getByRole("heading", { name: "تسجيل الدخول" })).toBeInTheDocument();
});
it("translates all catalog entries and preserves user-provided plant names", () => {
  for (const [ar, en] of Object.entries(cloudEnglish)) {
    expect(translateCloud(ar, "en")).toBe(en);
    expect(translateCloud(ar, "ar")).toBe(ar);
  }
  expect(translateCloud("محطة يافع", "en")).toBe("محطة يافع");
});
