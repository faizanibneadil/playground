"use client";

import { Dialog } from "@base-ui/react/dialog";
import { type ReactElement, type ReactNode, useState } from "react";
import { Codicon } from "@/components/icons/Codicon";
import { AlertDialog } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { usePlayground } from "@/context/playground-context";
import { type ThemePreference, useTheme } from "@/context/theme-context";
import { useMediaQuery } from "@/hooks/use-media-query";
import { PRESETS } from "@/lib/layout";
import { SHORTCUT_GROUPS } from "@/lib/shortcuts";
import { cn } from "@/lib/utils";
import { LayoutMap } from "./LayoutMap";
import { PanelButton } from "./PanelButton";
import { ProjectNameField } from "./ProjectNameField";
import { ShortcutKeys } from "./ShortcutKeys";
import { useWorkspace } from "./workspace";

const SECTIONS: { id: string; label: string }[] = [
  { id: "layout", label: "Layout" },
  { id: "panels", label: "Panels" },
  { id: "editor", label: "Editor" },
  { id: "shortcuts", label: "Shortcuts" },
  { id: "project", label: "Project" },
];

/** A line of VS Code's settings tree: the open one is bold, without a fill. */
const NAV_ROW =
  "h-[22px] flex-none justify-start rounded-md border-0 px-2 py-0 text-[13px] leading-[22px] font-normal text-foreground/90 outline-none hover:bg-(--row-hover) hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-inset data-active:bg-transparent data-active:font-bold data-active:text-foreground data-active:shadow-none! dark:text-foreground/90 dark:data-active:bg-transparent dark:data-active:text-foreground pointer-coarse:h-10";

function Row({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-14 flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-border py-3 last:border-b-0">
      <div className="min-w-0 flex-1 basis-32">
        <p className="text-sm font-medium">{title}</p>
        {hint && <p className="text-[13px] text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </div>
  );
}

/** One choice out of a few, as a connected control. */
function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <fieldset aria-label={label} className="flex rounded-md bg-border p-0.5">
      {options.map((o) => (
        <label
          key={o.value}
          className="flex h-7 cursor-pointer items-center rounded-sm pointer-coarse:h-9 px-3 text-[13px] font-medium text-muted-foreground has-checked:bg-panel has-checked:text-foreground has-checked:shadow-panel has-focus-visible:ring-2 has-focus-visible:ring-ring"
        >
          <input
            type="radio"
            name={label}
            className="sr-only"
            checked={o.value === value}
            onChange={() => onChange(o.value)}
          />
          {o.label}
        </label>
      ))}
    </fieldset>
  );
}

function LayoutSection({ onDone }: { onDone: () => void }) {
  const { preference, setTheme } = useTheme();
  const { applyLayout, panels } = useWorkspace();
  const hasPreview = panels.some((p) => p.id === "output");
  return (
    <>
      <Row title="Theme">
        <Segmented<ThemePreference>
          label="Theme"
          value={preference}
          onChange={setTheme}
          options={[
            { value: "light", label: "Light" },
            { value: "dark", label: "Dark" },
            { value: "system", label: "System" },
          ]}
        />
      </Row>
      <div className="py-3">
        <p className="text-sm font-medium">Arrangement</p>
        <p className="text-[13px] text-muted-foreground">
          Start from one of these. Drag a panel by its title to another place, or onto
          another panel to join it, and drag the lines between panels to resize them.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                applyLayout(p.layout);
                onDone();
              }}
              className="group flex flex-col gap-2 rounded-lg p-2 text-left text-[13px] font-medium outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
            >
              <LayoutMap
                layout={p.layout}
                className="h-18 w-full rounded-sm border border-border bg-background p-1.5"
              />
              {hasPreview
                ? p.name
                : p.name
                    .replace(/preview|console/, "terminal")
                    .replace("Preview", "Terminal")}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}

function PanelsSection() {
  const { panels, isOpen, open, close } = useWorkspace();
  return (
    <>
      {panels.map(({ id, label, about }) => (
        <Row key={id} title={label} hint={about}>
          <Switch
            aria-label={label}
            checked={isOpen(id)}
            onCheckedChange={(on) => (on ? open(id) : close(id))}
          />
        </Row>
      ))}
    </>
  );
}

function EditorSection() {
  const { fontSize, zoomFont, wordWrap, setWordWrap } = useWorkspace();
  return (
    <>
      <Row title="Font size">
        <div className="flex items-center rounded-md bg-border p-0.5">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Smaller"
            onClick={() => zoomFont(-1)}
          >
            <Codicon name="remove" />
          </Button>
          <output className="w-12 text-center text-sm font-medium tabular-nums">
            {fontSize}px
          </output>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Bigger"
            onClick={() => zoomFont(1)}
          >
            <Codicon name="add" />
          </Button>
        </div>
      </Row>
      <Row
        title="Wrap long lines"
        hint="Keeps code inside the panel, with no sideways scrolling."
      >
        <Switch
          aria-label="Wrap long lines"
          checked={wordWrap}
          onCheckedChange={setWordWrap}
        />
      </Row>
    </>
  );
}

function ShortcutsSection() {
  return (
    <div className="grid gap-x-8 gap-y-5 py-3 sm:grid-cols-2">
      {SHORTCUT_GROUPS.map((group) => (
        <section key={group.title} aria-label={group.title}>
          <h3 className="mb-1 text-sm font-medium">{group.title}</h3>
          <dl>
            {group.items.map((s) => (
              <div
                key={s.action}
                className="flex items-center justify-between gap-3 py-1.5"
              >
                <dt className="min-w-0 text-[13px]">{s.action}</dt>
                <dd>
                  <ShortcutKeys shortcut={s} />
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}

function ResetProject({ onDone }: { onDone: () => void }) {
  const { actions } = usePlayground();
  return (
    <AlertDialog
      trigger={
        <Button variant="destructive">
          <Codicon name="discard" /> Reset
        </Button>
      }
      title="Reset this playground?"
      description="All files will be replaced with the starter files. This can't be undone."
      action="Reset"
      onAction={() => {
        actions.reset();
        onDone();
      }}
    />
  );
}

function ProjectSection({ onDone }: { onDone: () => void }) {
  return (
    <>
      <Row title="Name">
        <div className="w-56 max-w-full">
          <ProjectNameField />
        </div>
      </Row>
      <Row title="Start over" hint="Puts the starter files back.">
        <ResetProject onDone={onDone} />
      </Row>
    </>
  );
}

/** Everything that isn't needed while coding, behind one gear (the trigger). */
export function SettingsDialog({ trigger }: { trigger: ReactElement }) {
  const [open, setOpen] = useState(false);
  const [section, setSection] = useState("layout");
  const wide = useMediaQuery("(min-width: 640px)");
  const done = () => setOpen(false);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger render={trigger} />
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-scrim transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <Dialog.Popup
          className={cn(
            "fixed z-50 flex flex-col overflow-hidden border border-(--card-edge) bg-popover text-popover-foreground shadow-(--widget-shadow) outline-none transition-[transform,opacity] duration-200 ease-out data-ending-style:opacity-0 data-starting-style:opacity-0",
            // A sheet from the bottom on phones, a centred window otherwise.
            "inset-x-0 bottom-0 max-h-[85dvh] rounded-t-2xl pb-[env(safe-area-inset-bottom)] max-sm:data-ending-style:translate-y-8 max-sm:data-starting-style:translate-y-8",
            "sm:inset-0 sm:m-auto sm:h-[calc((100dvh-35px)*0.8)] sm:max-h-none sm:w-[min(80vw,64rem)] sm:rounded-2xl sm:pb-0 sm:data-ending-style:scale-[0.98] sm:data-starting-style:scale-[0.98]",
          )}
        >
          <div className="flex h-[34px] shrink-0 items-center justify-between border-b border-border bg-background pr-2 pl-3 pointer-coarse:h-11">
            <Dialog.Title className="text-xs font-semibold">Settings</Dialog.Title>
            <Dialog.Close render={<PanelButton icon="close" label="Close settings" />} />
          </div>
          <Tabs
            value={section}
            onValueChange={(v) => setSection(String(v))}
            orientation={wide ? "vertical" : "horizontal"}
            className="min-h-0 flex-1 flex-col gap-0 sm:flex-row"
          >
            <div className="flex shrink-0 flex-col border-border p-3 max-sm:border-b sm:my-4 sm:w-48 sm:border-r sm:py-0 sm:pl-6">
              <TabsList className="flex h-auto! w-full flex-wrap justify-start gap-0 bg-transparent p-0 sm:flex-col sm:flex-nowrap">
                {SECTIONS.map(({ id, label }) => (
                  <TabsTrigger key={id} value={id} className={NAV_ROW}>
                    {label}
                  </TabsTrigger>
                ))}
              </TabsList>
              <button
                type="button"
                onClick={() => {
                  done();
                  document.getElementById("about")?.showPopover();
                }}
                className={cn(NAV_ROW, "mt-auto text-left max-sm:hidden")}
              >
                About and FAQ
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-2 sm:px-8">
              <TabsContent value="layout">
                <LayoutSection onDone={done} />
              </TabsContent>
              <TabsContent value="panels">
                <PanelsSection />
              </TabsContent>
              <TabsContent value="editor">
                <EditorSection />
              </TabsContent>
              <TabsContent value="shortcuts">
                <ShortcutsSection />
              </TabsContent>
              <TabsContent value="project">
                <ProjectSection onDone={done} />
                <div className="sm:hidden">
                  <Row title="About and FAQ">
                    <Button
                      variant="outline"
                      onClick={() => {
                        done();
                        document.getElementById("about")?.showPopover();
                      }}
                    >
                      Open
                    </Button>
                  </Row>
                </div>
              </TabsContent>
            </div>
          </Tabs>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
