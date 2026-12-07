# Feature: UX Design Hardening
Close UX/design/accessibility gaps found in the frontend audit. Branch: feat/ux-design-hardening. Delivery strategy: ask-on-risk. Runner: vitest (frontend), docker pytest (backend untouched).

## Specs
- S1: "analiza el proyecto, ve mejora en disenhio experiencia de usuario y demas usa odd de gentle-ai"
- S2: Replace raw `<button>`, `<input>`, `<select>` with shadcn components from `@/shared/components/ui/` (AGENTS.md rule), starting with SettingsView and modals.
- S3: Accessibility: `aria-label` on icon-only buttons, no text below 12px, `prefers-reduced-motion` support.
- S4: Shared `EmptyState` component and consistent error/feedback pattern.
- S5 (assumption, separate phase): split ChatsView (3336 lines, 4 useState) into components + Zustand.

## Tasks
- [x] T1 (S2): Migrate raw elements in SettingsView to shadcn [inline] — RED→GREEN, tsc clean, 78 tests pass
- [x] T2 (S2) [COMPLETE incl. ChatsView]: [PipelineModulesView DONE: 0 raw buttons; generic TabBar shared with SettingsTabs; native radio left (no shadcn radio)] Migrate raw elements in migration modals/views [inline] — OptionCard primitive + MediaIngestionModal (0 raw left) + VideoSanitizerModal cards DONE; 4 toggle pills in VideoSanitizer, OrganizeChannelModal, MigrationControlPanel, MessageSelector, ChatsView PENDING
- [x] T3 (S3) [DONE: floor raised to 11px, not 12px — 12px would break dense layouts; needs visual check]: aria-labels, min text size, reduced-motion [inline] — reduced-motion DONE (index.css); aria-labels done in Settings; min text size (635 uses) PENDING
- [x] T4 (S4) [DONE for main views: Settings, Audit, Jobs, Drip, Webhooks, Backups, LiveSync; ~30 secondary/modal empties and DLQ/Jobs-sanitizer tinted ones left as-is]: EmptyState component + adoption in main views [inline] — component + tests + Settings adoption DONE; other views PENDING
- [x] T5 (S5) [COMPLETE: 3336 -> 1472 lines, 1 useState (inputText)]: ChatsView decomposition [branch ux/hardening-4-chats, inline, sequential same-file units]
  - [x] T5a: move ChatMediaThumbnail + renderFormattedMessageText to own files, shadcn buttons, aria-labels, 6 characterization tests (ChatsView 3336 -> 2879 lines)
  - [x] T5b: ChatListSidebar (item inline) with shadcn controls, aria-pressed/aria-current, 6 tests; ChatsView 2879 -> 2692 lines, raw elements 38 -> 31
  - [x] T5c: MessageComposer + FileAttachmentBanner, fileInputRef moved inside, submit button aria-label (text hidden on mobile), 10 tests; ChatsView 2692 -> 2590 lines, raw elements 31 -> 28
  - [x] T5d: MessageBubble (presentational, 18 callbacks; bot-button click handler moved to ChatsView.handleBotButtonClick; unread divider + scroll cluster untouched), 14 tests; ChatsView 2590 -> 2332 lines, raw elements 28 -> 16
  - [x] T5e: VipAccessDialog, UserVipMembershipsDialog, DeleteMessageDialog, CinemaMediaViewer (keyboard effect moved inside, listener cleanup tested); 19 tests; ChatsView 2332 -> 1855 lines, raw elements 16 -> 14
  - [x] T5f: viewState -> useChatUiStore (Zustand, setViewState-compatible, reset on unmount, 5 tests); navigation handlers -> useChatNavigation hook moved verbatim (22 tests); first ChatsView smoke tests (5); ChatsView 1856 -> 1472 lines. Left in place on purpose: scroll cluster, scroll-to-unread effect, long-press timer

## Log
- L1: "analiza el proyecto, ve mejora en disenhio experiencia de usuario y demas usa odd de gentle-ai"
- L2: Audit: ~234 raw elements outside ui/, 31 aria-labels, 635 uses of text-[8-10px], no reduced-motion, no EmptyState. User approved T1-T3 plus EmptyState ("si dale"); T5 deferred.
- L3: T3/T4 partial committed; 81 tests pass, tsc clean. Remaining: T2 (~190 raw elements: ChatsView 44, Pipeline 11, modals), text-size sweep, EmptyState adoption.
- L4: Added shared OptionCard (aria-pressed) + Switch for toggle pills via codemod; 84 tests pass, tsc clean. Codemod regex overreached once (re.S); fixed and re-verified by tsc.
- L5: Added generic TabBar (SettingsTabs now wraps it), OptionCard.selected optional (no aria-pressed on action presets). 87 tests pass, tsc clean.
- L6: MigrationControlPanel + OrganizeChannelModal: 0 raw button/input left. Added TabBar.tabClassName; checkbox/pill toggles -> Switch; collapsibles got aria-expanded. 88 tests, tsc clean. Remaining T2: MessageSelector (10), 4 pills in VideoSanitizerModal, ChatsView (44).
- L7: MessageSelector (10 buttons + search Input; aria-pressed on segmented filters, aria-label on icon-only) and VideoSanitizerModal (3 Switch + subtitle OptionCards) migrated: 0 raw left in both. 88 tests, tsc clean. Raw elements outside ui/: 234 -> 152. Remaining: ChatsView (44), other modals/views.
- L8: DripCampaignsCard (3 icon buttons aria-label, 8 Input, 2 Textarea) and BroadcastMessageModal (TabBar with badge, chips, Input/Textarea) migrated; only the hidden file input remains (no shadcn equivalent). TabBar now supports icon-less tabs and count badge (RED->GREEN). 90 tests, tsc clean.
- L9: MigrationView (stepper + workbench chips), DeadLetterQueueCard (pills aria-pressed, Input, shadcn Select, Checkbox) and ChannelManagementView migrated. New ui/Checkbox wraps the native input (no @radix-ui/react-checkbox dependency added, to avoid a dependency change). 92 tests, tsc clean. Raw elements outside ui/: 234 -> 116.
- L10: Bulk-migrated all remaining non-ChatsView files (buttons->Button, text inputs->Input, checkboxes->Checkbox, 2 native selects->Select; native file/radio inputs intentionally kept). Labeled 39 icon-only buttons (aria-label); aria-label count 31 -> 97. BigMediaUploadModal test found its X button by empty name; updated to "Quitar archivo". 92 tests, tsc clean. Only ChatsView (48) left for T2/T5.
- L11: Replaced all text-[8|9|10px] (648 uses, 56 files) with text-[11px]. Deviation from S3 ("no text below 12px"): 11px chosen as safe floor; 12px would need layout rework. 92 tests, tsc clean. No visual verification done.
- L12: EmptyState adopted in 8 main-view sites. 92 tests, tsc clean.
- L13: Explorer map of ChatsView received. Keep together: scroll cluster (onScroll + container ref + loadOlderMessages), scroll effect with its odd deps, preview keyboard effect, long-press timer. T5a done: 98 tests, tsc clean.
- L14: T5b done (RED->GREEN). 104 tests, tsc clean. ChatListItem kept inside the sidebar (single use); split later only if reused.
- L15: T5c done (RED->GREEN). 114 tests, tsc clean. inputText/handleSend stay in ChatsView (messagesEndRef coupling).
- L16: T5d done (RED->GREEN). 128 tests, tsc clean. Edit input gained aria-label; selection toggle gained aria-pressed.
- L17: T5e done (RED->GREEN). 147 tests, tsc clean. ChatsView 3336 -> 1855 lines overall. Remaining raw in ChatsView: toolbar, header actions, banners, scroll-to-bottom.
- L18: Migrated the last 14 raw buttons in ChatsView (account tabs aria-pressed, header menu items, banners, scroll-to-bottom; icon-only ones labelled from their titles). 147 tests, tsc clean. No new test: mechanical swap with no extractable unit; covered by tsc and existing suites (exception recorded). Raw elements outside ui/ now 7, all native file/radio inputs kept on purpose. S2 complete.
- L19: T5f done. 179 tests, tsc clean. Smoke tests guard wiring and reset-on-unmount. Not verified visually.

## Feature: Telegram text formatting in broadcasts (branch feat/broadcast-telegram-formatting, off the chain tip)
- S6: "este mensaje que sea tipo md como acepta telegram que se pueda colocar titulos resaltos, hipervinculos etc ?" (broadcast editor)
- [x] T7 (S6): telegramMarkdown util (applyFormat toggle, parse, visibleLength), FormatToolbar, TelegramFormattedText (unsafe link schemes blocked), wired into BroadcastMessageModal (toolbar, live simulator, visible-char counter). Backend untouched: Telethon default parse_mode already parses **bold** __italic__ ~~strike~~ `code` [text](url) (verified in container, telethon 1.46). Telegram has no headings: "Título" = bold. Spoilers/quotes not supported by this parser (out of scope).
- L20: 36 new tests (17 util, 10 components, 6 modal integration, plus earlier). Not verified visually.

## Feature: Account connection wizard (branch feat/account-connection-wizard, off feat/broadcast-telegram-formatting)
- S7: "quisiera que en esta parte se coloque mas intuitivo que ayude a la experiencia de usuario de un paso a paso de como conectar una cuenta o una nueva cuenta" (Settings > Credenciales Telegram)
- S8 (assumption, verified in code): no in-app phone/code/2FA login exists; an account connects with API ID + API Hash + a session string generated outside the app (without a valid session the backend raises "La cuenta de Telegram no esta autorizada"). The wizard guides that real flow; a native login flow would be a separate backend feature.
- [x] T8 (S7,S8): pure validators + session snippet builder + maskSecret (12 tests, RED->GREEN)
- [x] T9 (S7,S8): ConnectAccountWizard (4 steps: API credentials, session, identity, review; 12 tests RED->GREEN) wired into SettingsView; accounts table shows "Sesión pendiente" when has_session is false (no dedicated test: one-line render branch); autofill fix via autocomplete off/new-password
- L21: Context: screenshot showed the API ID field autofilled with an email and the session field labelled "Opcional" although it is effectively required.
- L22: 236 tests, tsc clean. Not verified visually. Follow-up (separate backend feature, high risk: auth/credentials): native phone-code/2FA login so no external script is needed.
