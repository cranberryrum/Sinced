//
//  MainTabView.swift
//  Sinced2
//
//  Created by AI on 2026-01-18.
//

import SwiftUI
import Combine

enum Tab {
    case home
    case settings
}

struct MainTabView: View {
    @EnvironmentObject var viewModel: EventViewModel
    @State private var selectedTab: Tab = .home
    @ObservedObject private var addFlow = AddFlow.shared
    @ObservedObject private var support = SupportPrompter.shared
    @ObservedObject private var reminderOffer = ReminderOffer.shared
    @ObservedObject private var resetRequest = ResetRequest.shared
    @ObservedObject private var whatsNew = WhatsNew.shared
    @ObservedObject private var updates = UpdateCheck.shared
    @State private var appIcon = AppIconChoice.current

    var body: some View {
        TabView(selection: $selectedTab) {
            EventListView()
                .environmentObject(viewModel)
                // The tab bar's ink below shouldn't reach the screens
                .tint(nil)
                .tag(Tab.home)
                .tabItem {
                    Label("Home", systemImage: "house.fill")
                }
            
            SettingsView()
                .tint(nil)
                .tag(Tab.settings)
                .tabItem {
                    Label("Settings", systemImage: "gearshape.fill")
                }
        }
        // The selected tab in the app's ink, not the system's blue
        .tint(Color.ink)
        .ignoresSafeArea(.keyboard, edges: .bottom)
        // Now and then, or from the tip line under a milestone: a gentle ask for a tip
        .sheet(item: $support.ask, onDismiss: support.askDidClose) { ask in
            SupportAskSheet(ask: ask, firstName: viewModel.firstName, onTipped: support.queueThanks)
        }
        .background {
            // The thank-you after tipping from that ask, once it has closed
            Color.clear.sheet(item: $support.thanks) { _ in
                TipLetterSheet(firstName: viewModel.firstName, place: "after_tip")
            }
        }
        .onChange(of: selectedTab, initial: true) { _, tab in
            Asks.shared.homeVisible = tab == .home
        }
        // Once, for someone who has never been asked about notifications
        .overlay {
            Color.clear.sheet(item: $reminderOffer.offer) { offer in
                ReminderOfferSheet(offer: offer)
                    .environmentObject(viewModel)
            }
        }
        // Once after updating, and the icon picker it leads to
        .overlay {
            Color.clear.sheet(isPresented: $whatsNew.isPresented, onDismiss: whatsNew.didClose) {
                WhatsNewSheet(event: viewModel.events.first?.masked)
            }
        }
        .overlay {
            Color.clear.sheet(isPresented: $whatsNew.showsIcons) {
                AppIconSheet(current: $appIcon).environmentObject(viewModel)
            }
        }
        // From the update's counter on Home
        .overlay {
            Color.clear.sheet(item: $updates.sheet) { UpdateSheet(release: $0) }
        }
        // A fix nobody should be without
        .overlay {
            Color.clear.sheet(item: $updates.important) { ImportantUpdateSheet(update: $0) }
        }
        .onReceive(viewModel.$eventToOpen.compactMap { $0 }) { _ in
            // Events open from the home tab
            selectedTab = .home
        }
        // Launching straight from a widget is a cold start, which doesn't
        // count as coming to the foreground, so ask here too
        .task {
            viewModel.checkOutsideResets()
            viewModel.checkMilestones()
            #if DEBUG
            if PromoWidgetExporter.requested { PromoWidgetExporter.run() }
            #endif
        }
        #if DEBUG
        .onReceive(DebugStates.shared.goHome) { selectedTab = .home }
        #endif
        .onReceive(WidgetGuideRouter.shared.$isRequested.filter { $0 }) { _ in
            // So does the widget guide
            selectedTab = .home
        }
        // Home Screen long-press menu
        .onReceive(QuickActions.shared.$newCounterRequested.filter { $0 }) { _ in
            selectedTab = .home
        }
        .onReceive(QuickActions.shared.$featureRequestsRequested.filter { $0 }) { _ in
            selectedTab = .settings
        }
        // Adding an event: a card over the tab bar that grows out of the + tile
        .overlay {
            if addFlow.isPresented {
                AddEventOverlay(viewModel: viewModel)
            }
        }
        // Delete or archive, from a long press on a home card: the event
        // page's card, growing out of the home card
        .overlay {
            if let event = addFlow.deleting {
                FloatingCardHost(source: addFlow.cardFrames[event.id] ?? .zero, sourceRadius: Radius.large, onDismissed: { addFlow.deleting = nil }) { close in
                    DeleteCard(event: event, close: close) { archive in
                        let title = event.title
                        if archive {
                            viewModel.archiveEvent(event)
                            ToastManager.shared.show("Archived “\(title)”", icon: "archivebox", kind: .info)
                        } else {
                            viewModel.deleteEvent(event)
                            ToastManager.shared.show("Deleted “\(title)”", icon: "trash", kind: .destructive)
                        }
                    }
                }
                .id(event.id)
            }
        }
        // Reset, from a widget's reset button: the same card as the event page's
        .onChange(of: resetRequest.eventID, initial: true) { _, id in
            if let id { openResetCard(for: id) }
        }
        .overlay {
            if let event = addFlow.resetting {
                FloatingCardHost(source: addFlow.cardFrames[event.id] ?? .zero, sourceRadius: Radius.large, onDismissed: {
                    addFlow.resetting = nil
                    viewModel.checkMilestones()
                }) { close in
                    ResetCard(event: event, viewModel: viewModel, source: "widget_card", close: close) {
                        viewModel.showResetToast(for: event)
                    }
                }
                .id(event.id)
            }
        }
        // A milestone or goal reached since the app last looked: home dims and
        // that card counts up to it, then confetti
        .overlay {
            if viewModel.spotlightShowing, let celebration = viewModel.celebration,
               let event = viewModel.events.first(where: { $0.id == celebration.eventID }) {
                MilestoneSpotlight(
                    celebration: celebration,
                    event: PrivacyLock.shared.display(event),
                    cardFrame: addFlow.cardFrames[event.id],
                    isQuiet: EventCategorizer.isTender(event.title),
                    offersShare: ShareMessage.mayOffer(event),
                    offersTip: { support.showsLine(for: celebration, events: viewModel.events) },
                    onOpen: viewModel.openCelebratedEvent,
                    onShare: viewModel.shareFromCelebration,
                    onTip: viewModel.tipFromCelebration,
                    onDismiss: viewModel.closeCelebration
                )
                .zIndex(10)
            }
        }
    }

    /// Home first, with anything open over it out of the way, then the card
    private func openResetCard(for id: UUID) {
        Asks.shared.noteArrivedWithPurpose()
        Analytics.track("widget_tapped", ["target": "reset"])
        viewModel.loadEvents()
        guard let event = viewModel.events.first(where: { $0.id == id }) else {
            resetRequest.eventID = nil
            return
        }
        selectedTab = .home
        addFlow.dismissImmediately()
        addFlow.deleting = nil
        addFlow.resetting = nil
        if viewModel.celebration != nil { viewModel.closeCelebration() }
        Asks.dismissPresented()

        Task {
            // Home has to be laid out for the card to grow out of the counter
            try? await Task.sleep(for: .milliseconds(450))
            guard resetRequest.eventID == id else { return }
            PrivacyLock.shared.whenUnlocked(event) { addFlow.resetting = event }
            resetRequest.eventID = nil
        }
    }
}

#Preview {
    MainTabView()
        .environmentObject(EventViewModel())
}

