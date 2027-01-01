"use client";

import { Dialog } from "@base-ui/react/dialog";
import {
  Code2,
  FolderCode,
  Info,
  Keyboard,
  LayoutDashboard,
  type LucideIcon,
  Minus,
  Mouse,
  PanelsTopLeft,
  Plus,
  RotateCcw,
  Settings,
  X,
} from "lucide-react";
import { type ReactNode, useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { usePlayground } from "@/context/playground-context";
import { type ThemePreference, useTheme } from "@/context/theme-context";
import { useMediaQuery } from "@/hooks/use-media-query";
import { DEFAULT_LAYOUT, PRESETS } from "@/lib/layout";
import { SHORTCUT_GROUPS, shortcutKeys, usePlatform } from "@/lib/shortcuts";
import { cn } from "@/lib/utils";
import { LayoutMap } from "./LayoutMap";
import { ProjectNameField } from "./ProjectNameField";
import { useWorkspace } from "./workspace";

const SECTIONS: { id: string; label: string; icon: LucideIcon }[] = [
  { id: "layout", label: "Layout", icon: LayoutDashboard },
  { id: "panels", label: "Panels", icon: PanelsTopLeft },
  { id: "editor", label: "Editor", icon: Code2 },
  { id: "shortcuts", label: "Shortcuts", icon: Keyboard },
  { id: "project", label: "Project", icon: FolderCode },
];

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
    <fieldset aria-label={label} className="flex rounded-md bg-muted p-0.5">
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
  const { mode, applyLayout, panels } = useWorkspace();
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
      {mode === "pair" ? (
        <Row
          title="Panels"
          hint="Tap an icon at the bottom to show or hide a panel. Two fit at a time. Drag the line between them to resize."
        >
          <Button
            variant="outline"
            onClick={() => {
              applyLayout({ ...DEFAULT_LAYOUT });
              onDone();
            }}
          >
            Reset panels
          </Button>
        </Row>
      ) : (
        <div className="py-3">
          <p className="text-sm font-medium">Arrangement</p>
          <p className="text-[13px] text-muted-foreground">
            Start from one of these. Drag a panel by its name onto another one to join
            them as tabs, and drag the lines between panels to make it yours.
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
      )}
    </>
  );
}

function PanelsSection() {
  const { mode, panels, isOpen, open, close } = useWorkspace();
  return (
    <>
      {mode === "pair" && (
        <p className="pt-3 text-[13px] text-muted-foreground">
          Two panels fit on this screen. Turning on a third replaces one of them.
        </p>
      )}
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
        <div className="flex items-center rounded-md bg-muted p-0.5">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Smaller"
            onClick={() => zoomFont(-1)}
          >
            <Minus />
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
            <Plus />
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
  const platform = usePlatform();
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
                <dd className="flex shrink-0 gap-1">
                  {shortcutKeys(s, platform).map((k) => (
                    <kbd
                      key={k}
                      className="flex h-6 min-w-6 items-center justify-center rounded-md bg-muted px-1.5 font-sans text-[13px] text-muted-foreground"
                    >
                      {k === "wheel" ? (
                        <Mouse className="size-3.5" aria-label="Wheel" />
                      ) : (
                        k
                      )}
                    </kbd>
                  ))}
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
  const { state, actions } = usePlayground();
  // Only an error from a Reset tried in this dialog is shown.
  const [attempted, setAttempted] = useState(false);
  const resetting = state.pendingAction === "reset";
  return (
    <AlertDialog onOpenChange={(open) => open && setAttempted(false)}>
      <AlertDialogTrigger render={<Button variant="destructive" />}>
        <RotateCcw /> Reset
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Reset this playground?</AlertDialogTitle>
          <AlertDialogDescription>
            All files will be replaced with the starter template
            {state.playgroundId
              ? " and the shared link for this playground will stop working"
              : ""}
            . This can&apos;t be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {attempted && state.actionError && (
          <p className="text-[13px] text-destructive">{state.actionError}</p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={resetting}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={resetting}
            onClick={async () => {
              setAttempted(true);
              if (await actions.reset()) onDone();
            }}
          >
            {resetting ? "Resetting…" : "Reset"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function ProjectSection({ onDone }: { onDone: () => void }) {
  const { isReadOnly } = usePlayground();
  return (
    <>
      <Row title="Name">
        <div className="w-56 max-w-full">
          <ProjectNameField />
        </div>
      </Row>
      {!isReadOnly && (
        <Row title="Start over" hint="Puts the starter files back.">
          <ResetProject onDone={onDone} />
        </Row>
      )}
    </>
  );
}

/** Everything that isn't needed while coding, behind one gear. */
export function SettingsDialog() {
  const [open, setOpen] = useState(false);
  const [section, setSection] = useState("layout");
  const wide = useMediaQuery("(min-width: 640px)");
  const done = () => setOpen(false);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger
        aria-label="Settings"
        title="Settings"
        className="flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none transition-colors pointer-coarse:size-9 hover:bg-foreground/10 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Settings className="size-4" />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-scrim transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <Dialog.Popup
          className={cn(
            "fixed z-50 flex flex-col overflow-hidden bg-popover text-popover-foreground shadow-pop outline-none transition-[transform,opacity] duration-200 ease-out data-ending-style:opacity-0 data-starting-style:opacity-0",
            // A sheet from the bottom on phones, a centred window otherwise.
            "inset-x-0 bottom-0 max-h-[85dvh] rounded-t-2xl pb-[env(safe-area-inset-bottom)] max-sm:data-ending-style:translate-y-8 max-sm:data-starting-style:translate-y-8",
            "sm:inset-0 sm:m-auto sm:h-[min(36rem,calc(100dvh-2rem))] sm:w-[min(46rem,calc(100vw-2rem))] sm:rounded-2xl sm:pb-0 sm:data-ending-style:scale-[0.98] sm:data-starting-style:scale-[0.98]",
          )}
        >
          <Tabs
            value={section}
            onValueChange={(v) => setSection(String(v))}
            orientation={wide ? "vertical" : "horizontal"}
            className="min-h-0 flex-1 flex-col gap-0 sm:flex-row"
          >
            <div className="flex shrink-0 flex-col gap-3 border-border bg-muted p-3 max-sm:border-b sm:border-r sm:w-44">
              <Dialog.Title className="px-2 pt-1 text-base font-medium">
                Settings
              </Dialog.Title>
              <TabsList className="grid h-auto! w-full grid-cols-5 gap-1 bg-transparent p-0 sm:grid-cols-1">
                {SECTIONS.map(({ id, label, icon: Icon }) => (
                  <TabsTrigger
                    key={id}
                    value={id}
                    className="h-8 flex-none px-1 sm:px-2 text-[13px] pointer-coarse:h-10 data-active:bg-foreground/8 data-active:shadow-none dark:data-active:border-transparent dark:data-active:bg-foreground/8 data-active:text-foreground sm:justify-start sm:gap-2.5"
                  >
                    <Icon className="max-sm:hidden" />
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
                className="mt-auto flex h-10 items-center gap-2.5 rounded-md px-2 text-[13px] font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring max-sm:hidden"
              >
                <Info className="size-4" /> About and FAQ
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-2 sm:pr-14">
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
          <Dialog.Close
            aria-label="Close settings"
            className="absolute top-3 right-3 flex size-9 items-center justify-center rounded-lg text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="size-4.5" />
          </Dialog.Close>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
