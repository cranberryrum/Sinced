//
//  ShareSheetView.swift
//  Sinced2
//
//  Share the card: swipe through the designs, or tap one in the row below,
//  then save or share it. Each card is drawn once when the sheet opens, and
//  that picture is what's shown, saved and sent.
//

import SwiftUI
import Photos

struct ShareSheetView: View {
    let event: SinceEvent
    @Environment(\.dismiss) var dismiss
    @AppStorage("share.design") private var designRaw = ShareDesign.look.rawValue
    @State private var isSharing = false
    @State private var showingSaveSuccess = false
    /// Every design as a picture, filled in as each is drawn
    @State private var pictures: [ShareDesign: UIImage] = [:]
    /// The card in the middle
    @State private var shown: ShareDesign?
    /// The last one picked
    @State private var opensOn: ShareDesign
    @State private var width: CGFloat = 0
    @State private var savedReset: Task<Void, Never>?
    /// The moment the sheet opened, so every card says the same
    @State private var now = Date()
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var saveError: SaveError?
    @State private var didShareOrSave = false

    private enum SaveError: Identifiable {
        case permissionDenied, failed
        var id: Self { self }
    }

    /// Set when sharing from a milestone or goal moment, for the message
    var moment: ShareMessage.Moment? = nil

    init(event: SinceEvent, moment: ShareMessage.Moment? = nil) {
        self.event = event
        self.moment = moment
        let saved = UserDefaults.standard.string(forKey: "share.design").flatMap(ShareDesign.init)
        _shown = State(initialValue: saved ?? .look)
        _opensOn = State(initialValue: saved ?? .look)
    }

    private var design: ShareDesign { shown ?? .look }

    var body: some View {
        VStack(spacing: 0) {
            topBar
            Group {
                carousel
                designPicker
            }
            // The card being saved or sent stays put
            .allowsHitTesting(!isSharing)
            actions.padding(.top, 20)
        }
        .padding(.bottom, 12)
        .frame(maxWidth: .infinity)
        .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { width = $0 }
        .sheetHeightPart()
        .frame(maxHeight: .infinity, alignment: .top)
        .fittedSheet(estimate: 620)
        .task { await drawAll() }
        .onAppear { Analytics.track("share_opened", event: event, ["moment": momentName, "milestone_days": moment?.days, "design": design.rawValue]) }
        .onChange(of: shown) { _, new in
            guard let new else { return }
            designRaw = new.rawValue
            showingSaveSuccess = false
            Haptics.tick()
        }
        .onDisappear {
            savedReset?.cancel()
            // Asked once this sheet is gone, so the two never stack
            if didShareOrSave {
                ReviewPrompter.considerAfterShare(events: [event])
                SupportPrompter.shared.noteShare(event)
            }
        }
        .alert(item: $saveError) { error in
            switch error {
            case .permissionDenied:
                return Alert(
                    title: Text("Can’t save to Photos"),
                    message: Text("Allow Sinced to add photos in Settings to save your card."),
                    primaryButton: .default(Text("Open Settings")) {
                        if let url = URL(string: UIApplication.openSettingsURLString) {
                            UIApplication.shared.open(url)
                        }
                    },
                    secondaryButton: .cancel()
                )
            case .failed:
                return Alert(
                    title: Text("Couldn’t save the image"),
                    message: Text("Something went wrong saving your card. Please try again."),
                    dismissButton: .default(Text("OK"))
                )
            }
        }
    }

    // MARK: Pieces

    private var topBar: some View {
        ZStack {
            Text("Share the card")
                .font(.text(.body, weight: .semibold))
                .foregroundStyle(Color.ink)
            HStack {
                Button { dismiss() } label: {
                    Image(systemName: "xmark")
                        .font(.icon(.medium, weight: .bold))
                        .foregroundStyle(Color.ink)
                        .frame(width: 44, height: 44)
                        .background(Circle().fill(Color.fieldFill))
                }
                .buttonStyle(PressableButtonStyle())
                .accessibilityLabel("Close")
                Spacer()
            }
        }
        .padding(.horizontal, 16)
        .padding(.top, 16)
    }

    /// Leaves a little of the cards either side in view. Smaller on short screens, where the sheet would run out of room.
    private var cardSide: CGFloat {
        guard width > 0 else { return 310 }
        return min(width - 104, width < 380 ? 250 : 310)
    }
    private let cardGap: CGFloat = 14

    private var carousel: some View {
        // Waits for the sheet's width, which decides where the last picked card sits
        Group {
            if width > 0 { cards } else { Color.clear }
        }
        .frame(height: cardSide)
        .padding(.top, 14)
        .padding(.bottom, 26)
    }

    private var cards: some View {
        let side = cardSide, step = side + cardGap, middle = width / 2, calm = reduceMotion
        return ScrollView(.horizontal) {
            HStack(spacing: cardGap) {
                // By the design itself, which is what `shown` holds
                ForEach(ShareDesign.allCases, id: \.self) { d in
                    picture(d)
                        .frame(width: side, height: side)
                        .clipShape(RoundedRectangle(cornerRadius: Radius.large, style: .continuous))
                        .elevation(.floating)
                        .scaleEffect(isSharing && d == design ? 0.97 : 1)
                        // Follows the finger: smaller and softer the further from the middle
                        .visualEffect { content, proxy in
                            let away = min(1, abs(proxy.frame(in: .named("cards")).midX - middle) / step)
                            return content
                                .scaleEffect(calm ? 1 : 1 - away * 0.1)
                                .blur(radius: away * 2.5)
                                .opacity(1 - away * 0.3)
                        }
                        .onTapGesture { show(d) }
                }
            }
            .scrollTargetLayout()
        }
        .contentMargins(.horizontal, max(0, (width - side) / 2), for: .scrollContent)
        .scrollTargetBehavior(.viewAligned(limitBehavior: .always))
        .scrollPosition(id: $shown, anchor: .center)
        // `scrollPosition` alone opens on the first card, whatever `shown` says
        .defaultScrollAnchor(UnitPoint(x: place(of: opensOn), y: 0.5), for: .initialOffset)
        .scrollIndicators(.hidden)
        .scrollClipDisabled()
        .coordinateSpace(.named("cards"))
        // One thing to swipe up and down on, rather than seven
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Card")
        .accessibilityValue("\(design.name). \(ShareMessage.streak(for: event, at: now)) since \(event.title)")
        .accessibilityAdjustableAction { direction in
            let all = ShareDesign.allCases, i = (all.firstIndex(of: design) ?? 0) + (direction == .increment ? 1 : -1)
            if all.indices.contains(i) { show(all[i]) }
        }
    }

    /// How far along the row a card is, 0 for the first and 1 for the last
    private func place(of d: ShareDesign) -> CGFloat {
        CGFloat(ShareDesign.allCases.firstIndex(of: d) ?? 0) / CGFloat(ShareDesign.allCases.count - 1)
    }

    @ViewBuilder private func picture(_ d: ShareDesign) -> some View {
        if let image = pictures[d] {
            Image(uiImage: image).resizable().interpolation(.high).transition(.opacity)
        } else {
            SharePalette.of(event).background
        }
    }

    private func show(_ d: ShareDesign) {
        guard d != shown else { return }
        withAnimation(reduceMotion ? .enter : .layout) { shown = d }
    }

    private var designPicker: some View {
        ScrollViewReader { reader in
            ScrollView(.horizontal) {
                HStack(spacing: 8) {
                    ForEach(ShareDesign.allCases) { d in
                        let on = d == design
                        Button { show(d) } label: {
                            VStack(spacing: 6) {
                                picture(d)
                                    .frame(width: 62, height: 62)
                                    .clipShape(RoundedRectangle(cornerRadius: Radius.small, style: .continuous))
                                    .overlay(RoundedRectangle(cornerRadius: Radius.small, style: .continuous).strokeBorder(Color.line))
                                    .padding(4)
                                    .overlay(
                                        RoundedRectangle(cornerRadius: Radius.small + 4, style: .continuous)
                                            .strokeBorder(Color.ink, lineWidth: 2)
                                            .opacity(on ? 1 : 0)
                                            .scaleEffect(on ? 1 : 0.92)
                                    )
                                Text(d.name)
                                    .font(.text(.note, weight: .semibold))
                                    .foregroundStyle(on ? Color.ink : Color.label)
                            }
                            .frame(minWidth: 72)
                            .animation(.enter, value: on)
                        }
                        .buttonStyle(PressableButtonStyle())
                        .accessibilityLabel(d.name)
                        .accessibilityAddTraits(on ? [.isButton, .isSelected] : .isButton)
                        .id(d)
                    }
                }
                .padding(.horizontal, 16)
            }
            .scrollIndicators(.hidden)
            .onAppear { reader.scrollTo(design, anchor: .center) }
            .onChange(of: shown) { withAnimation(reduceMotion ? .enter : .layout) { reader.scrollTo(design, anchor: .center) } }
        }
    }

    private var actions: some View {
        HStack(spacing: 10) {
            Button(action: saveToPhotos) {
                HStack(spacing: 8) {
                    Image(systemName: showingSaveSuccess ? "checkmark" : "arrow.down.to.line")
                        .font(.icon(.medium, weight: .semibold))
                        .contentTransition(.symbolEffect(.replace))
                    Text(showingSaveSuccess ? "Saved" : "Save")
                        .font(.text(.body, weight: .semibold))
                        .contentTransition(.opacity)
                }
                .foregroundStyle(showingSaveSuccess ? Color.primaryGreen : Color.ink)
                .frame(maxWidth: .infinity)
                .frame(height: 56)
                .background(Capsule().fill(Color.fieldFill))
            }
            .buttonStyle(PressableButtonStyle())
            .disabled(isSharing || showingSaveSuccess)

            Button(action: shareImage) {
                HStack(spacing: 8) {
                    Image(systemName: "square.and.arrow.up")
                        .font(.icon(.medium, weight: .semibold))
                    Text("Share").font(.text(.body, weight: .semibold))
                }
                .foregroundStyle(.white)
                .frame(maxWidth: .infinity)
                .frame(height: 56)
                .background(Capsule().fill(Color.ink))
            }
            .buttonStyle(PressableButtonStyle())
            .disabled(isSharing)
        }
        .padding(.horizontal, 16)
    }

    // MARK: Rendering

    /// The card in the middle first, then its neighbours outwards, letting the sheet move in between
    private func drawAll() async {
        let all = ShareDesign.allCases, start = all.firstIndex(of: design) ?? 0
        for d in all.enumerated().sorted(by: { abs($0.offset - start) < abs($1.offset - start) }).map(\.element) {
            guard !Task.isCancelled else { return }
            _ = draw(d)
            try? await Task.sleep(for: .milliseconds(16))
        }
    }

    /// The finished picture, drawn now if it hasn't been yet
    private func draw(_ d: ShareDesign) -> UIImage? {
        if let done = pictures[d] { return done }
        let side = ShareCard.side
        let image = ShareCard(event: event, design: d, now: now).renderToImage(size: CGSize(width: side, height: side), scale: 3)
        withAnimation(.enter) { pictures[d] = image }
        return image
    }

    /// The streak, the event and a link to Sinced, sent along with the card
    private var shareText: String {
        ShareMessage.text(for: event, moment: moment, at: now)
    }

    /// Why the share card was opened, for analytics
    private var momentName: String {
        switch moment {
        case .milestone: return "milestone"
        case .goal: return "goal"
        case .none: return "manual"
        default: return "other"
        }
    }

    private func shareImage() {
        isSharing = true
        
        Task {
            guard let image = draw(design) else {
                isSharing = false
                return
            }
            
            await MainActor.run {
                // Share the UIImage (system will handle compression appropriately for each destination)
                let activityViewController = UIActivityViewController(
                    activityItems: [
                        image,
                        ShareMessageItem(message: shareText, subject: "\(ShareMessage.streak(for: event, at: now)) since \(event.title)", image: image)
                    ],
                    applicationActivities: nil
                )
                
                // Exclude some activity types that don't make sense for images
                activityViewController.excludedActivityTypes = [
                    .addToReadingList,
                    .assignToContact,
                    .openInIBooks
                ]
                
                let windowScene = UIApplication.shared.connectedScenes
                    .compactMap { $0 as? UIWindowScene }
                    .first { $0.activationState == .foregroundActive }
                if let windowScene,
                   let window = windowScene.windows.first(where: \.isKeyWindow) ?? windowScene.windows.first,
                   let rootViewController = window.rootViewController {
                    
                    // Find the topmost presented view controller
                    var topController = rootViewController
                    while let presented = topController.presentedViewController {
                        topController = presented
                    }
                    
                    activityViewController.popoverPresentationController?.sourceView = window
                    activityViewController.popoverPresentationController?.sourceRect = CGRect(
                        x: window.bounds.midX,
                        y: window.bounds.midY,
                        width: 0,
                        height: 0
                    )
                    
                    activityViewController.completionWithItemsHandler = { activity, completed, _, _ in
                        isSharing = false
                        if completed { didShareOrSave = true }
                        Analytics.track(completed ? "share_completed" : "share_cancelled", event: event, [
                            // e.g. com.apple.UIKit.activity.Message, net.whatsapp.WhatsApp.ShareExtension
                            "destination": activity?.rawValue,
                            "design": design.rawValue,
                            "moment": momentName,
                            "milestone_days": moment?.days,
                        ])
                    }
                    
                    topController.present(activityViewController, animated: true)
                }
            }
        }
    }
    
    private func saveToPhotos() {
        isSharing = true
        
        Task {
            guard let imageData = draw(design)?.jpegData(compressionQuality: 0.92) else {
                isSharing = false
                saveError = .failed
                return
            }
            
            // Request photo library permission
            let status = await PHPhotoLibrary.requestAuthorization(for: .addOnly)
            
            guard status == .authorized || status == .limited else {
                await MainActor.run {
                    isSharing = false
                    saveError = .permissionDenied
                }
                return
            }
            
            // Save optimized JPEG to photo library
            do {
                try await PHPhotoLibrary.shared().performChanges {
                    let request = PHAssetCreationRequest.forAsset()
                    let options = PHAssetResourceCreationOptions()
                    options.uniformTypeIdentifier = "public.jpeg"
                    request.addResource(with: .photo, data: imageData, options: options)
                }
                
                await MainActor.run {
                    Analytics.track("card_saved_to_photos", event: event, ["design": design.rawValue, "moment": momentName, "milestone_days": moment?.days])
                    // Show success feedback
                    withAnimation(.layout) {
                        showingSaveSuccess = true
                    }
                    
                    Haptics.saved()
                    
                    isSharing = false
                    didShareOrSave = true
                    
                    // Reset after delay
                    savedReset?.cancel()
                    savedReset = Task {
                        try? await Task.sleep(for: .seconds(2))
                        guard !Task.isCancelled else { return }
                        // Quieter on the way back than on arrival
                        withAnimation(.enter) { showingSaveSuccess = false }
                    }
                }
            } catch {
                await MainActor.run {
                    isSharing = false
                    saveError = .failed
                }
            }
        }
    }
}

#Preview {
    ShareSheetView(
        event: SinceEvent(
            title: "No smoking",
            startedAt: Date().addingTimeInterval(-200 * 3600),
            widgetTimeUnit: .hours
        )
    )
}
