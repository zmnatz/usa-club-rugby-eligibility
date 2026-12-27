import { describe, expect, mock, test } from "bun:test";
import { Children, isValidElement, type ReactElement } from "react";
import { GoogleAnalytics, onEngagement } from "./GoogleAnalytics";

type ScriptProps = { id: string; src?: string; strategy: string; children?: string };

function scripts(id: string): ScriptProps[] {
  const tree = GoogleAnalytics({ id }) as ReactElement<{ children: ReactElement<ScriptProps>[] }> | null;
  if (!tree) return [];
  return Children.toArray(tree.props.children)
    .filter(isValidElement)
    .map((child) => (child as ReactElement<ScriptProps>).props);
}

describe("GoogleAnalytics", () => {
  test("loads nothing without a measurement ID", () => {
    expect(GoogleAnalytics({ id: "" })).toBeNull();
  });

  test("sets up the tag for the measurement ID after the page is interactive", () => {
    const [tag, config] = scripts("G-TEST123");
    expect(tag.id).toBe("G-TEST123");
    expect(config.strategy).toBe("afterInteractive");
    expect(config.children).toContain(`gtag('config', "G-TEST123");`);
  });

  test("counts opening the installed site and installing it, after the tag's config", () => {
    const [, config] = scripts("G-TEST123");
    const text = config.children ?? "";
    expect(text.indexOf("'open_installed_app'")).toBeGreaterThan(text.indexOf("gtag('config'"));
    expect(text).toContain("(display-mode: standalone)");
    expect(text).toContain("addEventListener('appinstalled'");
    expect(text).toContain("'install_app'");
  });

  test("quotes the ID rather than writing it into the script as code", () => {
    const [, config] = scripts("G-1'); alert(1); ('");
    expect(config.children).toContain(`gtag('config', "G-1'); alert(1); ('");`);
  });
});

describe("onEngagement", () => {
  test("waits for the visitor to do something, then loads once", () => {
    const load = mock(() => {});
    const stop = onEngagement(load);
    expect(load).not.toHaveBeenCalled();
    window.dispatchEvent(new Event("scroll"));
    window.dispatchEvent(new Event("keydown"));
    expect(load).toHaveBeenCalledTimes(1);
    stop();
  });

  test.each(["pointerdown", "keydown", "wheel", "touchstart", "scroll", "appinstalled"])("loads on %s", (name) => {
    const load = mock(() => {});
    onEngagement(load);
    window.dispatchEvent(new Event(name));
    expect(load).toHaveBeenCalledTimes(1);
  });

  test("loads at once in the installed site", () => {
    const matchMedia = window.matchMedia;
    window.matchMedia = (() => ({ matches: true })) as unknown as typeof window.matchMedia;
    const load = mock(() => {});
    onEngagement(load);
    window.matchMedia = matchMedia;
    expect(load).toHaveBeenCalledTimes(1);
  });
});
