# Sinced analytics

Anonymous usage data goes to PostHog (US cloud, org "Sinced", project 792146).
The dashboard is "Sinced launch": https://us.posthog.com/project/792146/dashboard/2459804

## How it works

- `Shared/Analytics.swift` is a small client that POSTs batches to `/batch/`. It does not use the PostHog SDK.
- Each install has a random ID (`distinct_id`). PostHog does not make person profiles (`$process_person_profile: false`).
- The widget extension queues events, and the app sends them the next time it is opened or backgrounded. The widget also sends, at most once a day, while it refreshes its timeline (never on a tap): it adds a `widget_heartbeat` and sends the queue, so people who only use the widget are counted.
- Location: PostHog GeoIP sets the country. The IP is not stored (`anonymize_ips`). The Hog transformation "Keep country only" removes city, postal code, coordinates and subdivision.
- Names of counters are never sent unless the person turns on Settings → Privacy & data → "Also share counter names". Then `title` is sent after it is scrubbed (`Analytics.scrubbed`).
- Debug builds have `build_type = debug` and the test-account filter excludes them. Screenshot and demo launch flags, and XCTest runs, send nothing.

## App Store campaign links

Installs from a shared link are counted by App Store Connect (Analytics → Campaigns), not here: the app can't tell which link brought someone. `AppStoreLinks.link(for:)` tags two links, `app-share` (the message with a share card) and `app-tell` (Tell a friend). The website's are `web-landing` and `web-since`. Tags start working once `AppStoreLinks.providerToken` is filled in; until then every link is the plain listing. Apple shows a campaign after five people have downloaded from it, and counts a download within 24 hours of the tap, so don't split these further.

## Properties on every event

`build_type` (debug, testflight, appstore), `process` (app, widget), `days_since_install`, `region`, `language`, `$app_version`, `$app_build`, `$os_version`, `$device_model`, `$timezone`, `$session_id` (app only), `$geoip_country_name` (set by PostHog).

## Properties that describe a counter

Events about one counter include `Analytics.describe(event)`: `category`, `intent` (quit, build, moment), `title_language`, `title_length`, `days_elapsed`, `goal_days`, `goal_reached`, `reset_count`, `best_run_days`, `theme`, `card_style`, `has_photo`, `reminder_enabled`, `reminder_type`, `is_archived`, `is_private`, and `title` only if the person opted in and the counter isn't private.

The categories are: grief, substances, digital, food, fitness, mental_health, health, relationships, pets_plants, home_chores, car_money, work_study, life_moments, reading_learning, other. `Shared/EventCategorizer.swift` sets the category on the phone, from English names and, from 2.2, Russian ones. Up to 2.1 nearly every Russian name was `other` with intent `moment`, so compare `category` and `intent` across that release only for `title_language` = en.

## Events

| Event | When | Key properties |
|---|---|---|
| app_installed | First open of a new install | |
| analytics_first_seen | First open after the update, for people who had Sinced before analytics | |
| app_updated | First open of a new version | previous_version |
| app_opened | App comes to the front | event_count, archived_count, onboarding_completed |
| app_backgrounded | App goes to the background | |
| daily_snapshot | Once a day on open | active_events, categories, quit/build/moment_events, events_with_goal/reminder/photo, longest_run_days, widget_count, has_widget, widget_families, notifications (`provisional` = never asked, gets quiet big-day notes), reminders_on_in_app, shares_event_names |
| onboarding_intro_skipped / onboarding_name_skipped | Skips in onboarding | |
| onboarding_completed | Onboarding finished | has_name |
| add_flow_opened | Add or edit sheet opened | mode, entry, preset_idea |
| name_idea_tapped | Suggested name tapped | idea |
| add_flow_closed | Sheet closed without saving | mode, entry, last_step, steps_visited, had_name, restored_draft |
| event_created | Counter saved | counter props, entry, idea, name_source, started, days_backdated, steps_visited, event_count_after, is_first_event, restored_draft |
| event_edited | Counter changed | fields_changed, previous_goal_days, previous_category |
| reminder_changed | Reminder for a counter changed | enabled, was_enabled, weekly_day_count, hour; source = reminder_offer when turned on from the offer |
| event_reset | Counter reset | source (app, widget_card = the reset card opened from a widget, control_center, shortcuts, notification; widget = the one-tap widget reset up to 2.1), run_days, has_note, backdated_hours |
| reset_undone | Reset undone | source (app, widget, control_center, home_card, event_page), days_later (from the app only) |
| goal_reached / milestone_reached | Celebration shown | milestone_days, is_comeback |
| celebration_action | Button in the celebration | action (set_next_goal, open_event, leave_tip; after 2.2: share) |
| event_archived / event_unarchived / event_deleted | | counter props |
| event_page_viewed | Counter page opened | counter props |
| share_opened | Share sheet opened | moment (manual, milestone, goal; always manual up to 2.2), milestone_days (with milestone and goal), design (look, horizon, rings, pile, spiral, receipt, bloom; up to 2.1: stamp, month, sentence) |
| share_completed / share_cancelled | Share finished | destination, design, moment, milestone_days |
| card_saved_to_photos | Card saved | design, moment, milestone_days |
| widget_tapped | App opened from a widget | target (reset = the widget's reset button, from 2.2) |
| widget_heartbeat | A widget refreshed; at most once a day per install, sent by the widget itself | widget_kind (small, pair, lock_screen), active_events, days_since_app_opened |
| widget_guide_requested / widget_guide_shown / widget_guide_closed | Widget guide | place |
| widget_nudge_action | Button on the widget nudge card | action |
| widget_added_after_nudge | A widget appeared after the nudge | |
| notification_permission_answered | iOS permission prompt answered | granted |
| notification_opened | Notification tapped | kind (reminder, milestone, widget_nudge), quiet (true while they've never been asked for permission) |
| notification_action | Button from a long-pressed notification | action (still_going, reset, later, fewer, share, next_goal, widget_guide), kind (the notification's category; after 2.2 also goal-quiet, a private counter's goal, which has no Share it) |
| reminders_master_toggled | Reminders switch in Settings | |
| tip_started / tip_purchased / tip_pending / tip_cancelled / tip_failed | Tip jar | tier, source (settings, support_ask, milestone, app_icon; deferred for one approved later), moment (what the sheet was about; empty from settings), price, currency, previous_tips |
| tip_line_shown | A quiet tip line appeared | place (milestone, app_icon), milestone_days |
| tip_line_tapped | That line was tapped, which opens the tip sheet | place |
| tip_letter_read / tip_letter_reply | The thank-you letter was opened, or read again / "Write back" in it | place (after_tip, settings), tips (read only) |
| support_ask_shown / support_ask_opted_out | The tip sheet opened by itself / "Don’t ask again" in it | shown: ask_number, moment (milestone, goal, share, widget); opted out: source, moment (also icon) |
| reminder_offer_shown | One-time reminder offer sheet (never asked about notifications, no reminders) | |
| reminder_offer_answered | Answer to that sheet | choice: daily, weekly, not_now |
| whats_new_shown | The What's new sheet, once after updating (never for new installs) | version |
| whats_new_action | A button in it; swiping it away sends nothing | action (got_it, icons), features_seen (with got_it) |
| update_card_shown / update_card_opened / update_card_dismissed | The update's counter on Home, for someone two weeks behind / its sheet of what's new / "Not now" | to_version |
| important_update_shown | The sheet switched on from `app-update.json`, at most once a day | to_version |
| update_tapped | On the way to the App Store | source (settings, home_card, important), to_version |
| review_prompt_requested | App Store review prompt requested | |
| settings_opened, share_the_love_opened (up to 2.1), rate_tapped, tell_a_friend_tapped, privacy_policy_opened, support_contact_tapped | Settings | |
| app_icons_opened | Settings → App icon | |
| app_icon_changed | An app icon was picked and iOS switched to it | `icon` |
| usage_data_turned_on / usage_data_turned_off | Privacy & data switch (off is the last event sent) | |
| event_names_sharing_on / event_names_sharing_off | Name sharing switch | |
| cloud_sync_turned_on / cloud_sync_turned_off | iCloud backup switch | |
| cloud_sync_error | iCloud refused a save | code |
| backup_exported | Copy saved to Files | event_count |
| backup_restored / backup_restore_failed | Restore from a copy | added, updated, in_file |
| private_unlocked | Face ID unlocked private counters | |
| quick_action_used | Home Screen long-press action | action (open_counter, new_counter, widget_guide, feature_requests, feedback) |
| feature_requests_opened | Request a feature page opened | idea_count (open ideas), votes_left |
| idea_voted / idea_unvoted | Vote on an idea; everyone has 3 (sent even with usage data off) | idea_id, idea, votes_left |
| feature_requested | Idea typed and sent (sent even with usage data off) | text, length, voted_ideas |

`daily_snapshot` also has `icloud_sync` (on, off, no_account, storage_full, failed) and `private_events`.

The idea list is `ideas.json` at the repo root, read by the app from GitHub `main`. Edit it there to change the list; keep each `id` stable. Optional `status` shows a badge, optional `votes` shows a number.
