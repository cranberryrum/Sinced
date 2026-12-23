//
//  AddFields.swift
//  Sinced2
//
//  Small pieces shared by the add card, the goal picker and settings:
//  name ideas, field colours, and a few button styles.
//

import SwiftUI
import UIKit

/// Shared values for fields and name ideas
enum AddFields {
    /// The most common things people count days since
    static let nameIdeas = [
        "Quit smoking", "Last cigarette", "No alcohol", "Quit vaping",
        "No caffeine", "No sugar", "No junk food", "No social media",
        "Started the gym", "Started running", "Meditating daily", "Started therapy",
        "New job", "Moved cities", "Got sober", "Last breakup",
        "First date", "Our anniversary", "Got a pet", "Last haircut",
        "Last vacation", "Called mom", "Last doctor visit", "Changed bedsheets",
        "Watered the plants", "Car service", "Started journaling", "Reading daily"
    ]

    static let maxTitleLength = 40
}

// MARK: - Pressable Button Style

/// Subtle press-down feedback for primary buttons
struct PressableButtonStyle: ButtonStyle {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed && !reduceMotion ? 0.97 : 1.0)
            .opacity(configuration.isPressed && reduceMotion ? 0.85 : 1.0)
            .animation(.press, value: configuration.isPressed)
    }
}

// MARK: - Image Picker

struct ImagePicker: UIViewControllerRepresentable {
    @Environment(\.dismiss) var dismiss
    @Binding var image: UIImage?
    var sourceType: UIImagePickerController.SourceType = .photoLibrary
    var requireSquareAspect: Bool = false
    
    func makeUIViewController(context: Context) -> UIImagePickerController {
        let picker = UIImagePickerController()
        picker.sourceType = sourceType
        picker.delegate = context.coordinator
        picker.allowsEditing = requireSquareAspect
        return picker
    }
    
    func updateUIViewController(_ uiViewController: UIImagePickerController, context: Context) {}
    
    func makeCoordinator() -> Coordinator {
        Coordinator(self)
    }
    
    class Coordinator: NSObject, UIImagePickerControllerDelegate, UINavigationControllerDelegate {
        let parent: ImagePicker
        
        init(_ parent: ImagePicker) {
            self.parent = parent
        }
        
        func imagePickerController(_ picker: UIImagePickerController, didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) {
            if let editedImage = info[.editedImage] as? UIImage {
                parent.image = editedImage
            } else if let originalImage = info[.originalImage] as? UIImage {
                // Crop to square if needed
                if parent.requireSquareAspect {
                    parent.image = cropToSquare(image: originalImage)
                } else {
                    parent.image = originalImage
                }
            }
            
            parent.dismiss()
        }
        
        func imagePickerControllerDidCancel(_ picker: UIImagePickerController) {
            parent.dismiss()
        }
        
        private func cropToSquare(image: UIImage) -> UIImage {
            let sideLength = min(image.size.width, image.size.height)
            let xOffset = (image.size.width - sideLength) / 2
            let yOffset = (image.size.height - sideLength) / 2
            
            let cropRect = CGRect(x: xOffset, y: yOffset, width: sideLength, height: sideLength)
            
            guard let cgImage = image.cgImage?.cropping(to: cropRect) else {
                return image
            }
            
            return UIImage(cgImage: cgImage, scale: image.scale, orientation: image.imageOrientation)
        }
    }
}

// MARK: - Theme Card Button Style

struct ThemeCardButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.92 : 1.0)
            .animation(.press, value: configuration.isPressed)
    }
}
